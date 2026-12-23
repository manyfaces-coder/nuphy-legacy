// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it } from "vitest";
// @ts-expect-error The guide is plain JavaScript.
import { guideEntries } from "../src/air75GuideData.js";
// @ts-expect-error The display model is plain JavaScript.
import { guideVariants } from "../src/air75GuideSelection.js";
// @ts-expect-error The existing physical artwork is plain JavaScript.
import { Air75 } from "../src/keyboards.js";

type Entry = { id: string; keys?: string };
type Variant = { ids: string[]; label: [string, string] };
const entries: Entry[] = guideEntries;
const positions = (id: string) =>
    (guideVariants(entries.find((e) => e.id === id)) as Variant[]).map(
        (v) => v.ids,
    );
it("only describes actual Air75 positions in each available variant", () => {
    const ids = new Set(
        Air75.getLayout("mac")
            .flat()
            .map((k: { id: string }) => k.id),
    );
    expect(ids.size).toBe(84);
    const all = entries.flatMap((e) => positions(e.id));
    expect(all).toHaveLength(22);
    for (const combo of all) {
        expect(combo.length).toBeGreaterThan(0);
        expect(combo.length).toBe(new Set(combo).size);
        for (const key of combo) expect(ids.has(key)).toBe(true);
    }
});
it("shows one Bluetooth channel or brightness direction at a time", () => {
    expect(positions("bluetooth")).toEqual([
        ["fn", "num1"],
        ["fn", "num2"],
        ["fn", "num3"],
    ]);
    expect(positions("backlight-brightness")).toEqual([
        ["fn", "up"],
        ["fn", "down"],
    ]);
    expect(positions("sidelight-brightness")).toEqual([
        ["fn", "fwdslash", "up"],
        ["fn", "fwdslash", "down"],
    ]);
});
it("keeps punctuation physical and preserves both mentions of the same charge chord", () => {
    expect(positions("battery-check")).toEqual([["fn", "backslash"]]);
    expect(positions("battery-indicator-off")).toEqual(
        positions("battery-check"),
    );
    expect(positions("battery-indicator")).toEqual([["fn", "rbracket"]]);
});
it("does not infer a hardware combination from operating-system setup or the switch/indicator prose", () => {
    expect(positions("assistant")).toEqual([["assistant"]]);
    for (const id of [
        "system-mode",
        "wired",
        "wireless",
        "power-off",
        "indicator-left",
        "indicator-right",
    ]) {
        expect(positions(id)).toEqual([]);
    }
});
