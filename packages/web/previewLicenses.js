// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);

function dependency(name, license, filename) {
    const manifest = require.resolve(`${name}/package.json`);
    const data = JSON.parse(readFileSync(manifest, "utf8"));
    if (data.name !== name || data.license !== license)
        throw new Error(`Verify and update the preview notice for ${name}.`);
    return {
        text: readFileSync(join(dirname(manifest), filename), "utf8"),
        version: data.version,
    };
}

/** Ship the licenses of the code and font files emitted by today's build. */
export function previewLicenses() {
    return {
        name: "preview-licenses",
        generateBundle(_options, bundle) {
            const entries = Object.values(bundle);
            const modules = entries
                .filter((entry) => entry.type === "chunk")
                .flatMap((chunk) => Object.keys(chunk.modules))
                .map((id) => id.replaceAll("\\", "/"));
            const dependencies = ["yaml", "@fontsource/nunito"];
            const isPackage = (id, name) =>
                id.includes(`/node_modules/${name}/`);
            const unknown = modules.find(
                (id) =>
                    id.includes("/node_modules/") &&
                    !dependencies.some((name) => isPackage(id, name)),
            );
            if (unknown)
                throw new Error(
                    "A new npm package was bundled. Verify and update the preview notices.",
                );
            if (
                !modules.some((id) => isPackage(id, "yaml")) ||
                !modules.some((id) =>
                    id.includes("vite/modulepreload-polyfill"),
                ) ||
                !entries.some(
                    (entry) =>
                        entry.type === "asset" &&
                        /nunito-.*\.woff2?$/.test(entry.fileName),
                )
            )
                throw new Error(
                    "Bundled packages do not match the current preview notice inventory.",
                );

            const yaml = dependency("yaml", "ISC", "LICENSE");
            const nunito = dependency(
                "@fontsource/nunito",
                "OFL-1.1",
                "LICENSE",
            );
            const vite = dependency("vite", "MIT", "LICENSE.md");
            const viteCore = vite.text.split(
                "\n# Licenses of bundled dependencies",
            )[0];
            if (!viteCore?.includes("MIT License"))
                throw new Error("Verify the Vite browser helper notice.");
            const notices = {
                "GPL-3.0.txt": readFileSync(
                    new URL("../../LICENSE", import.meta.url),
                    "utf8",
                ),
                "yaml-ISC.txt": yaml.text,
                "Nunito-OFL-1.1.txt": nunito.text,
                "Vite-MIT.txt": viteCore + "\n",
                "inventory.json":
                    JSON.stringify(
                        {
                            "yaml": { version: yaml.version, license: "ISC" },
                            "@fontsource/nunito": {
                                version: nunito.version,
                                license: "OFL-1.1",
                            },
                            "vite/modulepreload-polyfill": {
                                version: vite.version,
                                license: "MIT",
                            },
                        },
                        null,
                        2,
                    ) + "\n",
            };
            for (const [name, source] of Object.entries(notices))
                this.emitFile({
                    type: "asset",
                    fileName: `licenses/${name}`,
                    source,
                });
        },
    };
}
