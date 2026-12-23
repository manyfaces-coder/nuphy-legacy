// SPDX-License-Identifier: GPL-3.0-or-later
import {
    constants,
    closeSync,
    fstatSync,
    lstatSync,
    openSync,
    readSync,
} from "node:fs";
import { InvalidRecord, maxFile, parsePair, requireValid } from "./records.js";
import { compare } from "./compare.js";
import { simulate, scenarios } from "./simulation.js";

function localFile(path: string) {
    const prior = lstatSync(path);
    requireValid(prior.isFile() && prior.size <= maxFile, "unsupported-file");
    const fd = openSync(
        path,
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
        const stat = fstatSync(fd);
        requireValid(
            stat.isFile() &&
                stat.ino === prior.ino &&
                stat.dev === prior.dev &&
                stat.size === prior.size,
            "file-changed",
        );
        const data = Buffer.alloc(maxFile + 1);
        let offset = 0;
        while (offset < data.length) {
            const n = readSync(fd, data, offset, data.length - offset, null);
            if (!n) break;
            offset += n;
        }
        requireValid(
            offset === stat.size && fstatSync(fd).mtimeMs === stat.mtimeMs,
            "file-changed",
        );
        return data.subarray(0, offset);
    } finally {
        closeSync(fd);
    }
}

async function main(args: string[]) {
    if (args.length === 1 && args[0] === "demo") {
        console.log(
            "Offline simulation | Synthetic observations only | No hardware access",
        );
        const controller = new AbortController();
        for (const scenario of scenarios) {
            const { pair, calls } = await simulate(scenario, controller.signal);
            const report = compare(pair);
            const ranges = (rows: [number, number][]) =>
                rows
                    .map(([lo, hi]) => (lo === hi ? String(lo) : lo + "-" + hi))
                    .join(",") || "none";
            console.log(
                scenario +
                    " | " +
                    calls.length +
                    " simulated reads | profile " +
                    ranges(report.profile.rangesInclusive) +
                    " | palette " +
                    ranges(report.palette.rangesInclusive) +
                    " | " +
                    report.interpretation.outcome +
                    " | " +
                    report.interpretation.hypothesis,
            );
        }
        console.log(
            "Offsets include ID at 0. No visible color, freshness or safe write established.",
        );
        return;
    }
    if (args.length === 2 && args[0] === "compare" && args[1]) {
        console.log(
            JSON.stringify(compare(parsePair(localFile(args[1]))), null, 2),
        );
        return;
    }
    console.error("Usage: node cli.js demo | node cli.js compare PAIR.json");
    process.exitCode = 2;
}
try {
    await main(process.argv.slice(2));
} catch (error) {
    // Suppress underlying JSON, OS errors, paths and untrusted values.
    console.error(
        JSON.stringify({
            outcome: "rejected",
            reason:
                error instanceof InvalidRecord ? error.message : "invalid-file",
        }),
    );
    process.exitCode = 1;
}
