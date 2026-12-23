// SPDX-License-Identifier: GPL-3.0-or-later
// Internal offline evidence model. No runtime or transport integration.
import { LIGHTING_EFFECTS } from "./lighting.js";

interface RgbObservation {
    model: string;
    usbRelease: number | null;
    format: string;
    config: Uint8Array;
    frame: Uint8Array;
}

type RgbColor = readonly [number, number, number];

interface EffectChoice {
    effectId: number;
    color?: unknown;
}

interface ColorChoice extends EffectChoice {
    bank: string;
}

type ByteChange = { offset: number; before: number; after: number };
type UnsupportedReason =
    | "unqualified-observation"
    | "unsupported-effect"
    | "effect-has-no-color"
    | "unsupported-bank"
    | "invalid-color"
    | "unexpected-response-shape"
    | "unsupported-bank-state";

type ColorPlan =
    | { status: "unsupported"; reason: UnsupportedReason }
    | { status: "offline-only"; changes: readonly ByteChange[] };

type EffectIntent =
    | { kind: "effect-only"; effectId: number }
    | { kind: "color"; effectId: number; color: RgbColor }
    | { kind: "unsupported"; reason: "unsupported-effect" | "invalid-color" };

function isRgbByte(value: unknown): value is number {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= 255
    );
}

/** Interpret a local choice, not a statement about what hardware supports. */
export function normalizeRgbEffectIntent(choice: EffectChoice): EffectIntent {
    const effect = LIGHTING_EFFECTS.find(({ id }) => id === choice.effectId);
    if (!effect) return { kind: "unsupported", reason: "unsupported-effect" };
    // A hidden colour control from a previous selection isn't part of this intent.
    if (!effect.color) return { kind: "effect-only", effectId: effect.id };

    const { color } = choice;
    if (!Array.isArray(color) || color.length !== 3)
        return { kind: "unsupported", reason: "invalid-color" };
    const [r, g, b] = color;
    if (!isRgbByte(r) || !isRgbByte(g) || !isRgbByte(b))
        return { kind: "unsupported", reason: "invalid-color" };
    return { kind: "color", effectId: effect.id, color: [r, g, b] };
}

function unsupported(reason: UnsupportedReason): ColorPlan {
    return { status: "unsupported", reason };
}

function hasBytes(
    data: Uint8Array,
    offset: number,
    expected: readonly number[],
): boolean {
    return expected.every((value, i) => data[offset + i] === value);
}

const bankSignature = [0x5a, 0xa5, 0x03, 0x03] as const;
const breathingEffectId = 2;

/**
 * Preview only the first palette colour for the already-active Breathing effect.
 *
 * Scope: the single Air75 V1 0x0119 observation in apelleti/nupsi#1. These
 * offsets count the report ID in the original reads. The reported two bank
 * positions are deliberately not mapped to Mac/Win. Source metadata is a
 * caller-supplied observation, not proof of device identity or freshness.
 * Never generates a SET report or changes an input.
 */
export function planObservedAir75RgbColor(
    observation: RgbObservation,
    choice: ColorChoice,
): ColorPlan {
    if (
        observation.model !== "air75-v1" ||
        observation.usbRelease !== 0x0119 ||
        observation.format !== "raw-feature-responses"
    ) {
        return unsupported("unqualified-observation");
    }
    const intent = normalizeRgbEffectIntent(choice);
    if (intent.kind === "unsupported") return unsupported(intent.reason);
    if (intent.kind === "effect-only")
        return unsupported("effect-has-no-color");
    if (intent.effectId !== breathingEffectId)
        return unsupported("unsupported-effect");
    if (choice.bank !== "first" && choice.bank !== "second")
        return unsupported("unsupported-bank");

    const { config, frame } = observation;
    if (
        config.length !== 262 ||
        frame.length !== 1032 ||
        !hasBytes(config, 0, [0x06, 0x83, 0xb6]) ||
        !hasBytes(frame, 0, [0x06, 0x88, 0x00]) ||
        !hasBytes(config, 14, bankSignature) ||
        !hasBytes(config, 137, bankSignature)
    ) {
        return unsupported("unexpected-response-shape");
    }
    const block = choice.bank === "first" ? 14 : 137;
    const params = block + 24 + 2 * (breathingEffectId - 1);
    const brightness = config[params + 1]! & 0x0f;
    if (
        config[block + 7] !== breathingEffectId ||
        config[params] !== 0 ||
        brightness < 1 ||
        brightness > 4
    ) {
        return unsupported("unsupported-bank-state");
    }
    // First RGB in the effect-2 group for each bank; both observed visually.
    const offset = choice.bank === "first" ? 50 : 554;
    const changes = intent.color.flatMap((after, i) => {
        const before = frame[offset + i]!;
        return before === after ? [] : [{ offset: offset + i, before, after }];
    });
    return { status: "offline-only", changes };
}
