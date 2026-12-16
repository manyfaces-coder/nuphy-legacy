// SPDX-License-Identifier: GPL-3.0-or-later
// Adapted from Nupsi bd15225 layouts.test.ts, extended for NuPhy Legacy 2026-12-16.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import YAML from "yaml";
import {
    AIR75,
    buildKeymapsFromYaml,
    parseAnnotatedHex,
    parseKeymapWords,
    remapsFromKeymap,
    serializeAir75Profile,
    type KeyboardMode,
    type RemapEntry,
} from "@nuphy-legacy/core";
// @ts-expect-error Inherited JavaScript layouts.
import { Air75 } from "../src/keyboards.js";
// @ts-expect-error Inherited JavaScript presets.
import * as presets from "../src/presets.js";

const { PRESET_GROUPS, activeOptionID, applyOption, usableGroups } = presets;

interface Key {
    id: string;
    label: string;
    name: string;
    width: number;
    remappable: boolean;
    defaultMapping: string;
    defaultModifiers: string[];
    altID: string | null;
    altLabel: string | null;
    altDefaultMapping: string;
    altDefaultModifiers: string[];
}
const layout = (mode: KeyboardMode): Key[][] => Air75.getLayout(mode);
const read = (path: string) =>
    readFileSync(join(__dirname, "../../..", path), "utf8");

function displayedDefaults(mode: KeyboardMode) {
    const entries: [string, RemapEntry][] = [];
    for (const key of layout(mode).flat()) {
        entries.push([
            key.id,
            { key: key.defaultMapping, modifiers: key.defaultModifiers },
        ]);
        if (key.altID)
            entries.push([
                key.altID,
                {
                    key: key.altDefaultMapping,
                    modifiers: key.altDefaultModifiers,
                },
            ]);
    }
    return entries;
}

for (const mode of ["win", "mac"] as const) {
    describe(`Air75 V1 ${mode}`, () => {
        const section = mode === "win" ? "keys" : "mackeys";
        const keys = layout(mode).flat();
        const indices = AIR75.indicesByKeyName[mode];
        const capture = parseKeymapWords(
            parseAnnotatedHex(read(`util/usb/Air75_${mode}.annotated.hex`)),
        );
        it("matches the source YAML and the complete captured payload", () => {
            expect(indices).toEqual(
                YAML.parse(read(`res/Air75/indices_${mode}.yml`)),
            );
            expect(AIR75.defaultKeymap[mode]).toEqual(
                YAML.parse(read(`res/Air75/default_keymap_${mode}.yml`)),
            );
            expect(AIR75.defaultKeymap[mode]).toEqual(capture);
            expect(Object.keys(indices)).toHaveLength(100);
            expect(new Set(Object.values(indices)).size).toBe(100);
            for (const index of Object.values(indices)) {
                expect(
                    Number.isInteger(index) &&
                        index >= 0 &&
                        index < capture.length,
                ).toBe(true);
            }
        });

        it("encodes every primary and alternate default at a unique named slot, including protected Fn", () => {
            const defaults = displayedDefaults(mode);
            const ids = defaults.map(([id]) => id);
            expect(new Set(ids).size).toBe(ids.length);
            expect(
                Object.keys(indices)
                    .filter((id) => !ids.includes(id))
                    .sort(),
            ).toEqual(["fn_down", "fn_left", "fn_right", "fn_up"]);
            expect(keys.filter((k) => !k.remappable).map((k) => k.id)).toEqual([
                "fn",
            ]);
            const profile = {
                air75BracketIds: "literal",
                [section]: Object.fromEntries(defaults),
            };
            expect(
                buildKeymapsFromYaml(AIR75, JSON.stringify(profile))[mode],
            ).toEqual(capture);
            expect(indices).toMatchObject({
                fn_up: 197,
                fn_down: 198,
                fn_left: 199,
                fn_right: 200,
            });
            expect([197, 198, 199, 200].map((i) => capture[i])).toEqual([
                0x1000c, 0x2000c, 0x3000b, 0x30012,
            ]);
        });

        it("aligns physical labels, names, indices, default codes and remapped words", () => {
            const targets = [
                ["lbracket", "[", "Left Bracket", 68, 0x2f000000],
                ["rbracket", "]", "Right Bracket", 159, 0x30000000],
                ["up", "˄", "Up Arrow", 149, 0x52000000],
                ["down", "˅", "Down Arrow", 150, 0x51000000],
                ["left", "˂", "Left Arrow", 151, 0x50000000],
                ["right", "˃", "Right Arrow", 152, 0x4f000000],
            ] as const;
            expect(
                layout(mode)[2]!
                    .slice(10, 14)
                    .map((k) => k.id),
            ).toEqual(["p", "lbracket", "rbracket", "backslash"]);
            expect(keys.find((k) => k.id === "lbracket")?.altLabel).toBe("{");
            expect(keys.find((k) => k.id === "rbracket")?.altLabel).toBe("}");
            expect(layout(mode)[4]!.at(-2)?.id).toBe("up");
            expect(
                layout(mode)[5]!
                    .slice(-3)
                    .map((k) => k.id),
            ).toEqual(["left", "down", "right"]);
            for (const [id, label, name, index, word] of targets) {
                expect(keys.find((k) => k.label === label)).toMatchObject({
                    id,
                    name,
                    defaultMapping: id,
                    defaultModifiers: [],
                    remappable: true,
                });
                expect(indices[id]).toBe(index);
                expect(capture[index]).toBe(word);
                const maps = buildKeymapsFromYaml(
                    AIR75,
                    `air75BracketIds: literal\n${section}: {${id}: esc}`,
                );
                const expected = [...capture];
                expected[index] = 0x29000000;
                expect(maps[mode]).toEqual(expected);
                expect(remapsFromKeymap(AIR75, expected, mode)).toEqual({
                    [id]: { key: "esc" },
                });
            }
        });

        it("represents scissors as Print Screen on Windows and Command+Shift+4 on Mac", () => {
            const win = mode === "win";
            expect(indices.screenshot).toBe(win ? 78 : 144);
            expect(capture[indices.screenshot!]).toBe(
                win ? 0x46000000 : 0x210a0000,
            );
            expect(keys.find((k) => k.label === "✂️")).toMatchObject({
                id: "screenshot",
                defaultMapping: win ? "sysrq" : "num4",
                defaultModifiers: win ? [] : ["meta", "shift"],
            });
        });
    });
}

it("uses the generated code and modifier dictionaries from the YAML sources", () => {
    expect(Air75.keycodes).toEqual(AIR75.keycodesByKeyName);
    expect(AIR75.keycodesByKeyName).toEqual(
        YAML.parse(read("res/NuPhy/keycodes.yml")),
    );
    expect(AIR75.modifiersByModifierName).toEqual(
        YAML.parse(read("res/NuPhy/modifiers.yml")),
    );
});

it("keeps rows, widths, remappability and Fn availability aligned across modes", () => {
    const geometry = (mode: KeyboardMode) =>
        layout(mode).map((row) =>
            row.map((k) => [k.width, k.remappable, Boolean(k.altID)]),
        );
    expect(geometry("mac")).toEqual(geometry("win"));
    expect(
        layout("win")[5]!
            .slice(1, 5)
            .map((k) => k.id),
    ).toEqual(["lmeta", "lalt", "space", "ralt"]);
    expect(
        layout("mac")[5]!
            .slice(1, 5)
            .map((k) => k.id),
    ).toEqual(["lalt", "lmeta", "space", "rmeta"]);
});

it("validates all actual Air75 presets and restores the captured defaults without losing bracket or arrow edits", () => {
    const ids = (mode: KeyboardMode) =>
        new Set(
            displayedDefaults(mode)
                .map(([id]) => id)
                .filter((id) => id !== "fn"),
        );
    const groups = usableGroups(PRESET_GROUPS, {
        keys: ids("win"),
        mackeys: ids("mac"),
    });
    expect(groups).toEqual(PRESET_GROUPS);
    const draft = {
        keys: { rbracket: { raw: 0xffffffff } },
        mackeys: { down: { key: "a" } },
    };
    for (const group of groups) {
        if (group.id === "scissors-key")
            expect(group.options[0].hint).toMatch(/Print Screen.*⌘⇧4/);
        for (const option of group.options) {
            const edited = applyOption(draft, group, option.id);
            expect(activeOptionID(group, edited)).toBe(option.id);
            const maps = buildKeymapsFromYaml(
                AIR75,
                serializeAir75Profile(edited),
            );
            expect(maps.win[159]).toBe(0xffffffff);
            expect(maps.mac[150]).toBe(0x04000000);
            const reset = applyOption(edited, group, group.options[0].id);
            expect(reset).toEqual(draft);
            const defaults = buildKeymapsFromYaml(
                AIR75,
                serializeAir75Profile(reset),
            );
            expect(defaults.win[78]).toBe(0x46000000);
            expect(defaults.mac[144]).toBe(0x210a0000);
        }
    }
});
