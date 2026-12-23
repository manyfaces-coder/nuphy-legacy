// SPDX-License-Identifier: GPL-3.0-or-later
// Integration with the original project only. Never use sent reports as replies.
import { expect, it } from "vitest";
import {
    LIGHTING_FRAME_TEMPLATE_HEX,
    LIGHTING_CONFIG_TEMPLATE_HEX,
} from "../src/data/lighting.js";
import { parsePair } from "../diagnostic/records.js";
import { simulate, example } from "../diagnostic/simulation.js";
import { compare } from "../diagnostic/compare.js";

it.each([
    ["profile", LIGHTING_CONFIG_TEMPLATE_HEX],
    ["palette", LIGHTING_FRAME_TEMPLATE_HEX],
] as const)(
    "rejects the actual Legacy %s template presented as an inbound record",
    async (intent, hex) => {
        const { pair } = await simulate(
            "unchanged",
            new AbortController().signal,
        );
        const input = example(pair);
        const reply = input.before.replies[intent === "profile" ? 0 : 1]!;
        reply.hex = hex;
        reply.observedLength = 1032;
        expect(() => parsePair(Buffer.from(JSON.stringify(input)))).toThrow(
            "wrong-command",
        );
    },
);

it("retains the exact 14F preamble pattern and distinguishes the 4f zeroed convention", async () => {
    const { pair } = await simulate("unchanged", new AbortController().signal);
    const original = Buffer.from(LIGHTING_FRAME_TEMPLATE_HEX, "hex");
    const preamble = original.subarray(8, 29);
    expect(preamble.filter((v) => v !== 0)).toHaveLength(12);
    expect(preamble).toEqual(original.subarray(29, 50));
    pair.before.palette.bytes.set(preamble, 8);
    pair.after.palette.bytes.fill(0, 8, 29);
    const copy = parsePair(Buffer.from(JSON.stringify(example(pair))));
    expect([...copy.before.palette.bytes.slice(8, 29)]).toEqual([...preamble]);
    const report = compare(copy);
    expect(report.palette.differentPositions).toBe(12);
    expect(report.interpretation.hypothesis).toBe("none");
});
