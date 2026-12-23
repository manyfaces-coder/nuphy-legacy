// SPDX-License-Identifier: GPL-3.0-or-later
import { intents, type Envelope, type Pair } from "./records.js";

function details(e: Envelope) {
    return {
        framing: e.framing,
        observedLength: e.observedLength,
        lengthBasis: e.lengthBasis,
        freshness: e.freshness,
        correlation: e.correlation,
    };
}

function differences(a: Envelope, b: Envelope) {
    const offsets: number[] = [];
    const ranges: [number, number][] = [];
    for (let i = 0; i < Math.max(a.bytes.length, b.bytes.length); i++) {
        // A missing byte differs even from zero. No implicit tail padding.
        if (a.bytes[i] === b.bytes[i]) continue;
        offsets.push(i);
        const last = ranges.at(-1);
        if (last && last[1] + 1 === i) last[1] = i;
        else ranges.push([i, i]);
    }
    return {
        offsets,
        summary: {
            before: details(a),
            after: details(b),
            differentPositions: offsets.length,
            rangesInclusive: ranges,
        },
    };
}

function limitations(pair: Pair) {
    const { before: a, after: b } = pair;
    const reasons = new Set<string>();
    if (pair.session !== "same") reasons.add("session");
    if (pair.visual !== "one-visible-static-fn-right")
        reasons.add("visual-step");
    if (a.source !== b.source) reasons.add("provenance");
    for (const key of Object.keys(a.context) as (keyof typeof a.context)[]) {
        if (a.context[key] === "unknown" || a.context[key] !== b.context[key])
            reasons.add(key);
    }
    if (a.context.mode !== "static") reasons.add("mode");
    if (a.context.mixed !== "off") reasons.add("mixed");
    for (const intent of intents) {
        if (a[intent].observedLength !== b[intent].observedLength)
            reasons.add("different-lengths");
        for (const reply of [a[intent], b[intent]]) {
            if (reply.lengthBasis !== "returned-count")
                reasons.add("length-basis");
            if (reply.freshness !== "supported") reasons.add("freshness");
            if (reply.correlation !== "supported") reasons.add("correlation");
        }
    }
    return [...reasons];
}

// A narrow hypothesis from 14F4's 4f host path, never a decoded device state.
// Require one low-nibble transition between ordinary slots, or one aligned
// triple in a candidate Static row. Never classify another effect by ordinal.
function classify(pair: Pair, p: number[], f: number[]) {
    if (!p.length && !f.length) return "unchanged";
    const param = p[0];
    const selector =
        param !== undefined &&
        p.length === 1 &&
        [38, 161].includes(param) &&
        [pair.before, pair.after].every(
            (o) => (o.profile.bytes[param]! & 15) < 7,
        ) &&
        ((pair.before.profile.bytes[param]! ^
            pair.after.profile.bytes[param]!) &
            0xf0) ===
            0;
    const triple = [29, 533].some(
        (start) =>
            f.length > 0 &&
            f.every(
                (i) =>
                    i >= start &&
                    i < start + 21 &&
                    Math.floor((i - start) / 3) ===
                        Math.floor((f[0]! - start) / 3),
            ),
    );
    if ((p.length && !selector) || (f.length && !triple))
        return "unknown-region-or-pattern";
    if (selector && triple) return "combined";
    return selector ? "parameter-only" : "palette-only";
}
export function compare(pair: Pair) {
    const { before: a, after: b } = pair;
    const profile = differences(a.profile, b.profile);
    const palette = differences(a.palette, b.palette);
    const blockers = limitations(pair);
    const outcome = blockers.length
        ? "inconclusive"
        : classify(pair, profile.offsets, palette.offsets);
    return {
        format: "air75-rgb-diff-v1",
        provenance: [a.source, b.source],
        context: [a.context, b.context],
        session: pair.session,
        visual: pair.visual,
        offsets: "zero-based-id-inclusive",
        profile: profile.summary,
        palette: palette.summary,
        interpretation: {
            outcome,
            blockers,
            hypothesis:
                outcome === "parameter-only"
                    ? "selector-candidate"
                    : outcome === "palette-only"
                      ? "stored-color-candidate"
                      : "none",
            basis: "conditional-4f-host-layout",
            freshnessVerified: false,
            physicalCause: "unresolved",
            physicalAccess: "blocked",
        },
    };
}
