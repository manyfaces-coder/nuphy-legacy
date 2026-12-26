// SPDX-License-Identifier: GPL-3.0-or-later
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
    copyFileSync,
    cpSync,
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import {
    basename,
    dirname,
    isAbsolute,
    join,
    relative,
    resolve,
} from "node:path";

const [input, destination, baseCommit, store, ...extra] = process.argv.slice(2);
if (
    !input ||
    !destination ||
    !/^[0-9a-f]{40}$/.test(baseCommit ?? "") ||
    !store ||
    extra.length
) {
    throw new Error(
        "Usage: node scripts/package-preview.mjs <selected-source-dir> <new-output-dir> <base-commit> <existing-pnpm-store-dir>",
    );
}

const source = realpathSync(input);
const output = join(
    realpathSync(dirname(resolve(destination))),
    basename(resolve(destination)),
);
const storeDir = realpathSync(store);
const relation = relative(source, output);
if (
    relation === "" ||
    (!isAbsolute(relation) && relation !== ".." && !relation.startsWith("../"))
)
    throw new Error("The output directory must be outside the selected tree.");
if (existsSync(output))
    throw new Error("Choose a new output directory; nothing was overwritten.");

function checkSourceTree(dir) {
    for (const name of readdirSync(dir)) {
        if (
            [
                ".git",
                "node_modules",
                "dist",
                "dist-private",
                ".DS_Store",
            ].includes(name) ||
            name.startsWith(".env")
        ) {
            throw new Error(
                "Use a clean, explicitly selected source tree, not a working checkout.",
            );
        }
        const item = join(dir, name);
        const stat = lstatSync(item);
        if (stat.isDirectory()) checkSourceTree(item);
        else if (!stat.isFile())
            throw new Error(
                "The selected tree must contain only regular files and directories.",
            );
    }
}

checkSourceTree(source);
const pinnedNode = readFileSync(join(source, ".nvmrc"), "utf8").trim();
const manifest = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
const pnpm = manifest.packageManager?.match(/^pnpm@(\d+\.\d+\.\d+)$/)?.[1];
if (process.versions.node !== pinnedNode || !pnpm)
    throw new Error(
        "Use the exact Node.js and pnpm versions pinned in the selected tree.",
    );
if (
    execFileSync("pnpm", ["--version"], {
        cwd: source,
        encoding: "utf8",
    }).trim() !== pnpm
)
    throw new Error(`Use the pinned pnpm version: ${pnpm}.`);
if (!lstatSync(storeDir).isDirectory())
    throw new Error("The existing pnpm store must be a directory.");

const work = mkdtempSync(join(tmpdir(), "nuphy-preview-"));
const archive = "nuphy-legacy-source.tar.gz";
try {
    const sourceArchive = join(work, archive);
    const buildTree = join(work, "source");
    const env = { ...process.env, COPYFILE_DISABLE: "1", CI: "true" };
    delete env.TAR_OPTIONS;
    mkdirSync(buildTree);
    const tarVersion = execFileSync("tar", ["--version"], {
        env,
        encoding: "utf8",
    });
    const anonymousOwner = tarVersion.startsWith("bsdtar")
        ? [
              "--uid",
              "0",
              "--gid",
              "0",
              "--uname",
              "root",
              "--gname",
              "root",
              "--no-mac-metadata",
          ]
        : tarVersion.startsWith("tar (GNU tar)")
          ? ["--owner=0", "--group=0", "--numeric-owner"]
          : null;
    if (!anonymousOwner)
        throw new Error("Use bsdtar or GNU tar for source packaging.");
    // Build from the exact archive we ship, rather than from the live checkout.
    // USTAR and explicit ownership avoid local user names and extended metadata.
    execFileSync(
        "tar",
        [
            "-czf",
            sourceArchive,
            "--format=ustar",
            ...anonymousOwner,
            "-C",
            source,
            ".",
        ],
        { env },
    );
    const sha256 = createHash("sha256")
        .update(readFileSync(sourceArchive))
        .digest("hex");
    execFileSync("tar", ["-xzf", sourceArchive, "-C", buildTree], { env });
    for (const args of [
        ["install", "--offline", "--frozen-lockfile", "--store-dir", storeDir],
        ["test"],
        ["lint"],
        ["build"],
    ]) {
        execFileSync("pnpm", args, { cwd: buildTree, env, stdio: "inherit" });
    }

    const dist = join(buildTree, "packages/web/dist");
    const notices = join(dist, "preview-notices.html");
    const template = readFileSync(notices, "utf8");
    const slot =
        /<!-- PACKAGE_SOURCE_START -->[\s\S]*?<!-- PACKAGE_SOURCE_END -->/;
    if (!slot.test(template))
        throw new Error("Missing source section in the preview notice.");
    const details = {
        format: "nuphy-legacy-preview-source-v1",
        sourceArchive: archive,
        sourceSHA256: sha256,
        baseCommit,
        node: pinnedNode,
        pnpm,
    };
    const sourceNotice = `
        <p><a href="./${archive}" download>Download corresponding source (.tar.gz) / Скачать исходный код (.tar.gz)</a></p>
        <p>SHA-256: <code>${sha256}</code></p>
        <p><a href="./source-sha256.txt">Checksum / Контрольная сумма</a> · <a href="./source-info.json">Build information / Сведения о сборке</a></p>
        <p>The archive identifies this build; the base commit is only a revision reference. Build instructions are in <code>docs/LOCAL_PREVIEW.md</code> inside the archive.</p>
        <p lang="ru">Сборку определяет архив; базовый коммит дан для справки. Инструкция: <code>docs/LOCAL_PREVIEW.md</code> в архиве.</p>`;
    writeFileSync(notices, template.replace(slot, sourceNotice));
    copyFileSync(sourceArchive, join(dist, archive));
    writeFileSync(join(dist, "source-sha256.txt"), `${sha256}  ${archive}\n`);
    writeFileSync(
        join(dist, "source-info.json"),
        JSON.stringify(details, null, 2) + "\n",
    );
    for (const file of [
        "index.html",
        "favicon.svg",
        "ru/air75-v1/index.html",
        "en/air75-v1/index.html",
        "guide-assets/guide.css",
        "guide-assets/location.js",
        "licenses/GPL-3.0.txt",
        "licenses/yaml-ISC.txt",
        "licenses/Nunito-OFL-1.1.txt",
        "licenses/Vite-MIT.txt",
        "licenses/inventory.json",
    ]) {
        if (!lstatSync(join(dist, file)).isFile())
            throw new Error(`The build is missing ${file}.`);
    }
    mkdirSync(output);
    cpSync(dist, output, { recursive: true });
    console.log(`Local preview: ${output}\nSource archive SHA-256: ${sha256}`);
} finally {
    rmSync(work, { recursive: true, force: true });
}
