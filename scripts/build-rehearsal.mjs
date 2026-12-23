// SPDX-License-Identifier: GPL-3.0-or-later
// Derive a projection, never serialize the templates or import the app.
import { buildLightingReports } from "../packages/core/dist/index.js";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const inputs = (r, g, b) => {
    const { handshakes, frame, config } = buildLightingReports({
        r,
        g,
        b,
        effect: 1,
    });
    return [...handshakes, frame, config];
};
const zero = inputs(0, 0, 0);
assert.equal(zero.length, 4);
const diff = (a, b) =>
    a.flatMap((report, i) => {
        assert.equal(report.length, b[i].length);
        return Array.from(report.keys())
            .filter((j) => report[j] !== b[i][j])
            .map((j) => [i, j]);
    });
const rgb = [0, 1, 2].map((c) => {
    const args = [0, 0, 0];
    args[c] = 255;
    const delta = diff(zero, inputs(...args));
    assert.equal(delta.length, 1);
    const [[index, offset]] = delta;
    assert.equal(index, 2);
    assert.ok(offset > 0);
    for (let value = 0; value < 256; value++) {
        args[c] = value;
        const reports = inputs(...args);
        assert.equal(reports[index][offset], value);
        assert.deepEqual(diff(zero, reports), value ? delta : []);
    }
    return offset;
});
assert.deepEqual(rgb, [533, 534, 535]);
assert.equal(zero[2][0], 6);
assert.deepEqual(diff(inputs(255, 64, 0), inputs(0, 64, 255)), [
    [2, 533],
    [2, 535],
]);
assert.deepEqual(diff(inputs(255, 64, 0), inputs(255, 64, 0)), []);
console.log(
    "Static verified across 768 channel values, a two-channel difference and an identical control. Frame ID 6. Payload offsets",
    rgb.map((x) => x - 1),
);
const read = (name) =>
    readFileSync(
        new URL("../tools/rgb-rehearsal/" + name, import.meta.url),
        "utf8",
    );
const html = read("index.html")
    .replace("/* CSS */", () => read("style.css"))
    .replace("/* JS */", () =>
        read("journal.js").replace(
            "PROJECTION",
            JSON.stringify({ id: zero[2][0], rgb }),
        ),
    );
assert(
    !html.includes("PROJECTION") &&
        html.includes("const projection = {") &&
        html.includes("color-scheme") &&
        !/\b(?:navigator|fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|eval|import|require)\b|https?:|<script[^>]+src/i.test(
            html,
        ),
);
writeFileSync(process.argv[2], html, { flag: "wx" });
