// SPDX-License-Identifier: GPL-3.0-or-later
// Exercise a compiled diagnostic with Node alone. Only generated inputs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
    mkdtempSync,
    readFileSync,
    writeFileSync,
    rmSync,
    symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [runtime, examples, option] = process.argv.slice(2);
assert(runtime && examples && (!option || option === "--make-examples"));
const dist = resolve(runtime);
const { simulate, scenarios, example } = await import(
    pathToFileURL(join(dist, "simulation.js")).href
);
const cli = join(dist, "cli.js");
const scratch = mkdtempSync(join(tmpdir(), "air75-synthetic-"));
let checked = 0;
function run(args, code = 0) {
    const result = spawnSync(process.execPath, [cli, ...args], {
        encoding: "utf8",
        timeout: 5000,
    });
    assert.equal(result.status, code);
    assert.doesNotMatch(
        result.stdout + result.stderr,
        /SECRET|[a-f0-9]{16}|[/\\]|"hex"|"bytes"|serial/i,
    );
    if (code === 0) assert.equal(result.stderr, "");
    else assert.equal(result.stdout, "");
    checked++;
    return code ? result.stderr : result.stdout;
}
try {
    assert.match(run(["demo"]), /Synthetic observations only/);
    const expected = {
        "parameter-only": ["parameter-only", "selector-candidate"],
        "palette-only": ["palette-only", "stored-color-candidate"],
        "combined": ["combined", "none"],
        "unchanged": ["unchanged", "none"],
        "unknown-region": ["unknown-region-or-pattern", "none"],
        "last-byte": ["unknown-region-or-pattern", "none"],
        "length-change": ["inconclusive", "none"],
    };
    for (const name of scenarios) {
        const { pair, calls } = await simulate(
            name,
            new AbortController().signal,
        );
        assert.deepEqual(calls, ["profile", "palette", "profile", "palette"]);
        const file = join(examples, name + ".json");
        const fixture = JSON.stringify(example(pair), null, 2) + "\n";
        if (option === "--make-examples")
            writeFileSync(file, fixture, { flag: "wx" });
        assert.equal(readFileSync(file, "utf8"), fixture);
        const result = JSON.parse(run(["compare", file]));
        const { outcome, hypothesis, physicalAccess } = result.interpretation;
        assert.deepEqual([outcome, hypothesis], expected[name]);
        assert.equal(physicalAccess, "blocked");
        assert.deepEqual(result.provenance, ["synthetic", "synthetic"]);
        if (name === "unknown-region")
            assert.deepEqual(result.palette.rangesInclusive, [[28, 28]]);
        if (name === "last-byte")
            assert.deepEqual(result.palette.rangesInclusive, [[1031, 1031]]);
        if (name === "length-change")
            assert.deepEqual(result.profile.rangesInclusive, [[262, 262]]);
    }
    const file = join(scratch, "SECRET.json");
    const reject = () =>
        assert.equal(JSON.parse(run(["compare", file], 1)).outcome, "rejected");
    reject();
    for (const input of [
        '{"SECRET":',
        " ".repeat(16385),
        '{"keys":{"end":"SECRET"}}',
    ]) {
        writeFileSync(file, input);
        reject();
    }
    const doc = JSON.parse(
        readFileSync(join(examples, "parameter-only.json"), "utf8"),
    );
    doc.before.replies[0].serial = "SECRET";
    writeFileSync(file, JSON.stringify(doc));
    reject();
    const link = join(scratch, "link.json");
    symlinkSync(resolve(examples, "unchanged.json"), link);
    run(["compare", link], 1);
    run(["compare", scratch], 1);
    run(["--live"], 2);
    run(["demo", "SECRET"], 2);
    console.log(
        "PASS",
        checked,
        "CLI invocations, including all seven synthetic pairs, input limits, rejection and sanitization.",
    );
} finally {
    rmSync(scratch, { force: true, recursive: true });
}
