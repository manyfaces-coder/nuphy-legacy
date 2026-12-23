// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";

import {
    normalizeRgbEffectIntent,
    planObservedAir75RgbColor,
} from "../src/air75RgbColorPlan.js";
import { buildLightingReports, LIGHTING_EFFECTS } from "../src/lighting.js";

function fakeObservation() {
    const frame = Uint8Array.from({ length: 1032 }, (_, i) => (i * 19) % 256);
    frame.set([0x06, 0x88, 0x00]);
    // Distinct sentinels for Static and Breathing in both banks.
    frame.set([11, 12, 13], 29);
    frame.set([21, 22, 23], 50);
    frame.set([31, 32, 33], 533);
    frame.set([41, 42, 43], 554);

    const config = Uint8Array.from({ length: 262 }, (_, i) => (i * 37) % 256);
    config.set([0x06, 0x83, 0xb6]);
    for (const block of [14, 137]) {
        config.set([0x5a, 0xa5, 0x03, 0x03], block);
        config[block + 7] = 2;
        config[block + 26] = 0;
        config[block + 27] = 0x24;
    }
    return {
        model: "air75-v1",
        usbRelease: 0x0119,
        format: "raw-feature-responses",
        config,
        frame,
    };
}

const request = {
    bank: "first",
    effectId: 2,
    color: [0, 0, 255],
} as const;

describe("RGB effect intents in the inherited twenty-effect catalog", () => {
    const noColorIds = [0, 3, 15, 16, 17];
    const red = [255, 0, 0] as const;
    const blue = [0, 0, 255] as const;

    it("covers all twenty distinct entries and the five hidden-color cases", () => {
        expect(new Set(LIGHTING_EFFECTS.map(({ id }) => id)).size).toBe(20);
        expect(
            LIGHTING_EFFECTS.filter(({ color }) => !color)
                .map(({ id }) => id)
                .sort((a, b) => a - b),
        ).toEqual(noColorIds);
    });

    it.each(LIGHTING_EFFECTS)(
        "$name handles only relevant draft inputs and keeps the hardware gate closed",
        ({ id }) => {
            const selected = (color: readonly [number, number, number]) => ({
                bank: "first",
                effectId: id,
                color,
            });
            const input = fakeObservation();
            if (noColorIds.includes(id)) {
                const selectionWithoutColor = {
                    ...selected(red),
                    get color(): never {
                        throw new Error("The hidden color control was read");
                    },
                };
                for (const choice of [
                    selected(red),
                    selected(blue),
                    selectionWithoutColor,
                    { bank: "first", effectId: id },
                ]) {
                    expect(normalizeRgbEffectIntent(choice)).toEqual({
                        kind: "effect-only",
                        effectId: id,
                    });
                    expect(planObservedAir75RgbColor(input, choice)).toEqual({
                        status: "unsupported",
                        reason: "effect-has-no-color",
                    });
                }

                // The old code always writes to its fixed location even when the
                // picker is hidden; changing the hidden value changed the frame.
                const legacyRed = buildLightingReports({
                    effect: id,
                    r: 255,
                    g: 0,
                    b: 0,
                });
                const legacyBlue = buildLightingReports({
                    effect: id,
                    r: 0,
                    g: 0,
                    b: 255,
                });
                expect(
                    [...legacyRed.frame.keys()].filter(
                        (offset) =>
                            legacyRed.frame[offset] !==
                            legacyBlue.frame[offset],
                    ),
                ).toEqual([533, 535]);
            } else {
                for (const color of [red, blue]) {
                    const choice = selected(color);
                    expect(normalizeRgbEffectIntent(choice)).toEqual({
                        kind: "color",
                        effectId: id,
                        color,
                    });
                    const plan = planObservedAir75RgbColor(input, choice);
                    if (id === 2) {
                        expect(plan).toEqual({
                            status: "offline-only",
                            changes: color.map((after, i) => ({
                                offset: 50 + i,
                                before: input.frame[50 + i],
                                after,
                            })),
                        });
                    } else {
                        expect(plan).toEqual({
                            status: "unsupported",
                            reason: "unsupported-effect",
                        });
                    }
                }
            }
            for (const usbRelease of [0x0124, null]) {
                expect(
                    planObservedAir75RgbColor(
                        { ...input, usbRelease },
                        selected(red),
                    ),
                ).toEqual({
                    status: "unsupported",
                    reason: "unqualified-observation",
                });
            }
        },
    );
});

describe("separate the legacy packet geometry and the Breathing colour target", () => {
    it("reproduces the selection defect without any change to report IDs or lengths", () => {
        function legacy(effect: number, b = 23) {
            return buildLightingReports({ r: 21, g: 22, b, effect });
        }
        const breathing = legacy(2);
        const changedColor = legacy(2, 255);
        const staticEffect = legacy(1);
        const shape = ({
            handshakes,
            frame,
            config,
        }: ReturnType<typeof legacy>) =>
            [...handshakes, frame, config].map((packet) => [
                packet[0],
                packet.byteLength - 1,
            ]);
        for (const result of [breathing, changedColor, staticEffect]) {
            expect(shape(result)).toEqual([
                [5, 5],
                [5, 5],
                [6, 1031],
                [6, 1031],
            ]);
        }
        const frameDiff = [...breathing.frame.keys()].filter(
            (i) => breathing.frame[i] !== changedColor.frame[i],
        );
        expect(frameDiff).toEqual([535]); // blue goes to Static, not either Breathing bank
        expect(changedColor.frame.slice(50, 53)).toEqual(
            breathing.frame.slice(50, 53),
        );
        expect(changedColor.frame.slice(554, 557)).toEqual(
            breathing.frame.slice(554, 557),
        );
        expect(changedColor.config).toEqual(breathing.config);
    });

    it.each([
        ["first", 50, [21, 22, 23]],
        ["second", 554, [41, 42, 43]],
    ] as const)(
        "plans blue only in the %s bank's Breathing slot and leaves inputs untouched",
        (bank, base, before) => {
            const input = fakeObservation();
            const originalFrame = input.frame.slice();
            const originalConfig = input.config.slice();
            const plan = planObservedAir75RgbColor(input, { ...request, bank });
            expect(plan).toEqual({
                status: "offline-only",
                changes: request.color.map((after, i) => ({
                    offset: base + i,
                    before: before[i],
                    after,
                })),
            });
            if (plan.status !== "offline-only")
                throw new Error("Expected a local preview");
            const preview = input.frame.slice();
            for (const change of plan.changes)
                preview[change.offset] = change.after;
            expect(preview.slice(base, base + 3)).toEqual(
                Uint8Array.of(0, 0, 255),
            );
            expect(
                [...preview.keys()].filter(
                    (i) => preview[i] !== originalFrame[i],
                ),
            ).toEqual([base, base + 1, base + 2]);
            expect(input.frame).toEqual(originalFrame);
            expect(input.config).toEqual(originalConfig);
        },
    );

    it("returns only the bytes that change, and none for the current colour", () => {
        const input = fakeObservation();
        expect(
            planObservedAir75RgbColor(input, {
                ...request,
                color: [21, 22, 255],
            }),
        ).toEqual({
            status: "offline-only",
            changes: [{ offset: 52, before: 23, after: 255 }],
        });
        expect(
            planObservedAir75RgbColor(input, {
                ...request,
                color: [21, 22, 23],
            }),
        ).toEqual({ status: "offline-only", changes: [] });
    });

    it("does not infer compatibility from the bytes, including with the owner's 0x0124", () => {
        const input = fakeObservation();
        for (const variant of [
            { usbRelease: 0x0124 },
            { usbRelease: null },
            { model: "air75-v2" },
            { format: "normalized-restore-image" },
        ]) {
            expect(
                planObservedAir75RgbColor({ ...input, ...variant }, request),
            ).toEqual({
                status: "unsupported",
                reason: "unqualified-observation",
            });
        }
    });

    it("will not infer a bank, select an unobserved effect, or coerce a colour", () => {
        const input = fakeObservation();
        for (const [variant, reason] of [
            [{ bank: "mac" }, "unsupported-bank"],
            [{ bank: "both" }, "unsupported-bank"],
            [{ effectId: 1 }, "unsupported-effect"],
            [{ effectId: 255 }, "unsupported-effect"],
            [{ color: undefined }, "invalid-color"],
            [{ color: [0, 0] }, "invalid-color"],
            [{ color: Array(3) }, "invalid-color"],
            [{ color: [256, 0, 0] }, "invalid-color"],
            [{ color: [0, 1.5, 255] }, "invalid-color"],
            [{ color: [0, NaN, 255] }, "invalid-color"],
        ] as const) {
            expect(
                planObservedAir75RgbColor(input, { ...request, ...variant }),
            ).toEqual({ status: "unsupported", reason });
        }
    });

    it("rejects padded, truncated and outgoing data, and verifies both bank signatures", () => {
        const input = fakeObservation();
        const damaged = input.config.slice();
        damaged[137] = 0;
        const padded = new Uint8Array(1032);
        padded.set(input.config);
        const legacy = buildLightingReports({ r: 1, g: 2, b: 3 });
        for (const variant of [
            { config: padded },
            { frame: input.frame.slice(0, -1) },
            { frame: legacy.frame },
            { config: legacy.config },
            { config: damaged },
        ]) {
            expect(
                planObservedAir75RgbColor({ ...input, ...variant }, request),
            ).toEqual({
                status: "unsupported",
                reason: "unexpected-response-shape",
            });
        }
    });

    it("never changes the effect, turns on lighting, or rewrites the selected palette", () => {
        for (const [offset, value] of [
            [21, 1],
            [40, 7],
            [40, 1],
            [41, 0x20],
            [41, 0x25],
        ] as const) {
            const input = fakeObservation();
            input.config[offset] = value;
            expect(planObservedAir75RgbColor(input, request)).toEqual({
                status: "unsupported",
                reason: "unsupported-bank-state",
            });
            // This fixture changes only the nonselected bank for this request.
            expect(
                planObservedAir75RgbColor(input, { ...request, bank: "second" })
                    .status,
            ).toBe("offline-only");
        }
    });
});
