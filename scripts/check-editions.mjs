// SPDX-License-Identifier: GPL-3.0-or-later
// Check the actual Vite output alongside the behavioral guards in Vitest.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

function bundle(directory, privateBuild) {
    const base = new URL("../packages/web/" + directory + "/", import.meta.url);
    const files = readdirSync(base, { recursive: true, encoding: "utf8" });
    assert(files.includes("index.html"));
    assert.equal(files.includes("private.html"), privateBuild);
    const scripts = files.filter((name) => name.endsWith(".js"));
    assert(scripts.length > 0);
    return scripts
        .map((name) => readFileSync(new URL(name, base), "utf8"))
        .join("\n");
}

const ordinary = bundle("dist", false);
const beta = bundle("dist-private", true);
for (const marker of [
    "rgb-confirm",
    "private-confirm",
    "nuphy-legacy.rgb-receipt.v1",
    "nuphy-legacy.palette.v2.",
]) {
    assert(
        beta.includes(marker),
        "Missing private control or storage key: " + marker,
    );
    assert(
        !ordinary.includes(marker),
        "Private marker in public build: " + marker,
    );
}
// Public keymap reads send a selector. Only the private adapter dispatches
// settings using report 6. Review new send sites before changing this check.
assert.equal(ordinary.match(/sendFeatureReport/g)?.length, 1);
assert.doesNotMatch(ordinary, /sendFeatureReport\(\s*6\s*,/);
assert.match(beta, /sendFeatureReport\(\s*6\s*,/);
console.log(
    "PASS public and private entry points, UI, storage and HID send sites",
);
