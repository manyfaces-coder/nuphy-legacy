// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import {
    AIR75,
    AmbiguousBracketsError,
    createSnapshot,
    describeAir75Word,
    ProtectedFnError,
    verifySnapshot,
    previewAir75Profile,
    serializeSnapshot,
} from "../src/index.js";

async function baseline() {
    const win = [...AIR75.defaultKeymap.win];
    const mac = [...AIR75.defaultKeymap.mac];
    win[AIR75.indicesByKeyName.win.capslock!] = AIR75.keycodesByKeyName.b!;
    const unnamed = win.findIndex(
        (_, index) =>
            !Object.values(AIR75.indicesByKeyName.win).includes(index),
    );
    win[unnamed] = 0xdeadbeef;
    return serializeSnapshot(await createSnapshot(win, mac));
}

describe("offline Air75 profile comparison", () => {
    it("compares raw words with the saved snapshot, not factory defaults", async () => {
        const text = await baseline();
        const changes = await previewAir75Profile(text, "keys: {capslock: a}");
        expect(changes).toEqual({
            win: [
                {
                    index: AIR75.indicesByKeyName.win.capslock,
                    physicalKey: "capslock",
                    before: AIR75.keycodesByKeyName.b,
                    after: AIR75.keycodesByKeyName.a,
                },
            ],
            mac: [],
        });
        expect(await previewAir75Profile(text, "keys: {capslock: b}")).toEqual({
            win: [],
            mac: [],
        });
        expect(await previewAir75Profile(text, "")).toEqual({
            win: [],
            mac: [],
        });
    });

    it("keeps the modes separate and preserves raw zero and modifier chords", async () => {
        const changes = await previewAir75Profile(
            await baseline(),
            "keys: {up: {raw: 0}}\nmackeys: {up: {key: a, modifiers: [shift]}}",
        );
        expect(changes.win).toMatchObject([{ physicalKey: "up", after: 0 }]);
        expect(changes.mac).toMatchObject([
            {
                physicalKey: "up",
                after:
                    (AIR75.keycodesByKeyName.a! |
                        AIR75.modifiersByModifierName.shift!) >>>
                    0,
            },
        ]);
    });

    it("validates the snapshot and rejects invalid or ambiguous YAML before returning a diff", async () => {
        const text = await baseline();
        await expect(
            previewAir75Profile(
                text.replace("3735928559", "3735928558"),
                "keys: {esc: a}",
            ),
        ).rejects.toThrow(/checksum/i);
        await expect(
            previewAir75Profile(
                text,
                "keys: {rbracket: esc}\nmackeys: {up: bad}",
            ),
        ).rejects.toThrow(/not found/);
        const ambiguous = "keys: {rbracket: esc}";
        await expect(
            previewAir75Profile(text, ambiguous),
        ).rejects.toBeInstanceOf(AmbiguousBracketsError);
        const { win } = await previewAir75Profile(text, ambiguous, {
            air75BracketIds: "nupsi-legacy",
        });
        expect(win).toMatchObject([{ physicalKey: "lbracket", index: 68 }]);
    });

    it("rejects changed Fn in merge but accepts the original raw word and keeps other bits exact", async () => {
        const win = [...AIR75.defaultKeymap.win];
        const mac = [...AIR75.defaultKeymap.mac];
        const winFn = AIR75.indicesByKeyName.win.fn!;
        const macFn = AIR75.indicesByKeyName.mac.fn!;
        win[winFn] = 0xfedcba98;
        mac[macFn] = 0;
        const text = await serializeSnapshot(await createSnapshot(win, mac));
        for (const [profile, section] of [
            ["keys: {fn: esc}", "keys"],
            ["keys: {fn: {raw: 0}}", "keys"],
            ["mackeys: {fn: {raw: 1}}", "mackeys"],
        ]) {
            const comparison = previewAir75Profile(text, profile);
            await expect(comparison).rejects.toBeInstanceOf(ProtectedFnError);
            await expect(comparison).rejects.toMatchObject({ section });
        }
        const profile =
            "keys: {fn: {raw: 4275878552}, capslock: esc}\nmackeys: {fn: {raw: 0}}";
        const changes = await previewAir75Profile(text, profile);
        expect(changes.win).toMatchObject([{ physicalKey: "capslock" }]);
        expect(changes.mac).toEqual([]);
        expect(
            await previewAir75Profile(
                text,
                "keys: {fn: {raw: 4275878552}}\nmackeys: {fn: a}",
                { strategy: "replace-win" },
            ),
        ).toEqual({ win: [], mac: [] });
        const snapshot = await verifySnapshot(text);
        expect(snapshot.win).toEqual(win);
        expect(snapshot.mac).toEqual(mac);
    });

    it("uses names for known words and lossless hex for unknown words", () => {
        expect(describeAir75Word(AIR75.keycodesByKeyName.sysrq!)).toEqual({
            key: "sysrq",
        });
        expect(describeAir75Word(0xffffffff)).toEqual({ raw: 0xffffffff });
    });
});

describe("explicit offline replacement preview", () => {
    it("distinguishes omitted keys from assignments and leaves the other mode alone", async () => {
        const text = await baseline();
        const yaml = "keys: {up: {raw: 0}}\nmackeys: {capslock: esc}";
        const merged = await previewAir75Profile(text, yaml);
        expect(merged.win).toMatchObject([{ physicalKey: "up", after: 0 }]);
        expect(merged.mac).toHaveLength(1);
        const replaced = await previewAir75Profile(text, yaml, {
            strategy: "replace-win",
        });
        expect(replaced).toEqual({
            win: [
                {
                    index: 3,
                    physicalKey: "capslock",
                    before: AIR75.keycodesByKeyName.b,
                    after: AIR75.defaultKeymap.win[3],
                    fromDefault: true,
                },
                ...merged.win,
            ],
            mac: [],
        });
        expect(
            await previewAir75Profile(text, yaml, { strategy: "replace-mac" }),
        ).toEqual({
            win: [],
            mac: merged.mac,
        });
        expect(
            await previewAir75Profile(text, yaml, { strategy: "replace-both" }),
        ).toEqual({
            win: replaced.win,
            mac: merged.mac,
        });
        expect(
            await previewAir75Profile(text, yaml, { strategy: "merge" }),
        ).toEqual(merged);
    });

    it("uses only named configurable slots, including mode-specific defaults, for explicit empty maps", async () => {
        const words = Array.from({ length: 256 }, (_, i) => 0xfedc0000 + i);
        const text = await serializeSnapshot(
            await createSnapshot(words, words),
        );
        const changes = await previewAir75Profile(
            text,
            "keys: {}\nmackeys: {}",
            { strategy: "replace-both" },
        );
        for (const mode of ["win", "mac"] as const) {
            const indices = AIR75.indicesByKeyName[mode];
            const expected = [...words];
            for (const [id, index] of Object.entries(indices)) {
                if (id !== "fn")
                    expected[index] = AIR75.defaultKeymap[mode][index]!;
            }
            const actual = [...words];
            for (const row of changes[mode]) {
                expect(row.fromDefault).toBe(true);
                expect(row.before).toBe(words[row.index]);
                actual[row.index] = row.after;
            }
            expect(actual).toEqual(expected);
            expect(actual[indices.fn!]).toBe(words[indices.fn!]);
            expect(changes[mode]).toHaveLength(Object.keys(indices).length - 1);
        }
    });

    it("rejects missing/null sections, invalid targets and protected Fn changes", async () => {
        const text = await baseline();
        for (const yaml of ["", "keys: null", "mackeys: {f5: a}"]) {
            await expect(
                previewAir75Profile(text, yaml, { strategy: "replace-win" }),
            ).rejects.toMatchObject({ section: "keys", reason: "missing" });
        }
        await expect(
            previewAir75Profile(text, "keys: {}", { strategy: "replace-both" }),
        ).rejects.toMatchObject({ section: "mackeys", reason: "missing" });
        await expect(
            previewAir75Profile(text, "mackeys: {fn: esc}", {
                strategy: "replace-mac",
            }),
        ).rejects.toMatchObject({ section: "mackeys", reason: "protected" });
        await expect(
            previewAir75Profile(text, "keys: {}", {
                // @ts-expect-error Dynamic UI input must fail closed.
                strategy: "replace",
            }),
        ).rejects.toThrow(/strategy/);
    });

    it("retains checksum, full profile validation and the explicit legacy bracket choice", async () => {
        const text = await baseline();
        const strategy = "replace-win";
        const yaml = "keys: {rbracket: {raw: 4294967295}}";
        await expect(
            previewAir75Profile(
                text.replace("3735928559", "3735928558"),
                yaml,
                { strategy },
            ),
        ).rejects.toThrow(/checksum/i);
        await expect(
            previewAir75Profile(text, "keys: {}\nmackeys: {up: bad}", {
                strategy,
            }),
        ).rejects.toThrow(/not found/);
        await expect(
            previewAir75Profile(text, yaml, { strategy }),
        ).rejects.toBeInstanceOf(AmbiguousBracketsError);
        const { win } = await previewAir75Profile(text, yaml, {
            strategy,
            air75BracketIds: "nupsi-legacy",
        });
        expect(win).toMatchObject([
            { physicalKey: "capslock", fromDefault: true },
            { physicalKey: "lbracket", index: 68, after: 0xffffffff },
        ]);
    });
});
