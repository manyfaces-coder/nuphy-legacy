// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import {
    AIR75,
    AmbiguousBracketsError,
    createSnapshot,
    describeAir75Word,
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

    it("uses names for known words and lossless hex for unknown words", () => {
        expect(describeAir75Word(AIR75.keycodesByKeyName.sysrq!)).toEqual({
            key: "sysrq",
        });
        expect(describeAir75Word(0xffffffff)).toEqual({ raw: 0xffffffff });
    });
});
