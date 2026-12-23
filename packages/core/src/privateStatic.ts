// SPDX-License-Identifier: GPL-3.0-or-later
// 14F14A · 2026-12-23. ID-inclusive offsets. No transport, templates or file inputs.
export type StaticState = Readonly<{
    profile: Uint8Array;
    palette: Uint8Array;
}>;
export type StaticAction = "apply" | "red";
type StaticStep = Readonly<{ kind: "red" | "save" | "select"; diff: string }>;
export type StaticPlan = Readonly<{
    action: StaticAction;
    draft: string;
    replace: boolean;
    steps: readonly StaticStep[];
}>;
export function equalBytes(a: Uint8Array, b: Uint8Array) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
}
function requireStatic(valid: boolean) {
    if (!valid) throw new Error("static-state");
}
const hex = (byte: number) => byte.toString(16).padStart(2, "0").toUpperCase();
function matches(a: Uint8Array, offset: number, bytes: number[]) {
    return bytes.every((n, i) => a[offset + i] === n);
}
export function checkProfile(p: Uint8Array) {
    requireStatic(
        p.length === 262 &&
            matches(p, 0, [6, 131, 182]) &&
            [14, 137].every((n) => matches(p, n, [90, 165, 3, 3])) &&
            p[8] === 0 &&
            p[21] === 9 &&
            p[38] === 5 &&
            p[55] === 4 &&
            p[144] === 12 &&
            p[161] === 0 &&
            p[54]! <= 7,
    );
}
export function checkPalette(p: Uint8Array) {
    requireStatic(
        p.length === 1032 &&
            matches(p, 0, [6, 136, 0]) &&
            [29, 260].every((n) => matches(p, n, [255, 0, 0, 255, 255, 0])) &&
            matches(p, 197, [255, 0, 0]),
    );
}
export function preset(state: StaticState) {
    return Object.freeze({
        index: state.profile[54]!,
        stored:
            "#" + Array.from(state.palette.subarray(200, 203), hex).join(""),
    });
}
export function staticPlan(
    state: StaticState,
    action: StaticAction,
    color: string,
): StaticPlan {
    checkProfile(state.profile);
    checkPalette(state.palette);
    const { index, stored } = preset(state);
    if (action === "red") color = "#FF0000";
    else
        requireStatic(
            typeof color === "string" && /^#[0-9A-F]{6}$/.test(color),
        );
    requireStatic(index === 0 || index === 1);
    const steps: StaticStep[] = [];
    const replace = action === "apply" && color !== stored;
    if (index === 1 && (action === "red" || replace))
        steps.push(Object.freeze({ kind: "red", diff: "[54] 01 → 00" }));
    if (replace) {
        const diff = [0, 1, 2]
            .flatMap((i) => {
                const from = hex(state.palette[200 + i]!);
                const to = color.slice(1 + 2 * i, 3 + 2 * i);
                return from === to
                    ? []
                    : ["[" + (200 + i) + "] " + from + " → " + to];
            })
            .join(" · ");

        steps.push(Object.freeze({ kind: "save", diff }));
    }
    if (action === "apply" && (index === 0 || replace))
        steps.push(Object.freeze({ kind: "select", diff: "[54] 00 → 01" }));
    // No approval for no-ops or unknown actions.
    requireStatic(steps.length > 0);
    return Object.freeze({
        action,
        draft: color,
        replace,
        steps: Object.freeze(steps),
    });
}

// Re-derive the closed sequence from the original baseline, including preceding
// deltas. The actual payload always takes its body from the latest live read.
// Outgoing host headers per Task 07 and util/nuphy-console-notes.md.
// The expected read image keeps the original GET header, even on profile edits.
export function prepareTransfer(
    live: StaticState,
    base: StaticState,
    plan: StaticPlan,
    ordinal: number,
) {
    const color = plan.draft;
    const canonical = staticPlan(base, plan.action, color);
    const step = canonical.steps[ordinal];
    requireStatic(
        !!step &&
            plan.draft === canonical.draft &&
            plan.replace === canonical.replace &&
            plan.steps.length === canonical.steps.length &&
            canonical.steps.every(
                (s, i) =>
                    s.kind === plan.steps[i]?.kind &&
                    s.diff === plan.steps[i]?.diff,
            ),
    );
    const expected = {
        profile: base.profile.slice(),
        palette: base.palette.slice(),
    };
    const advance = (kind: StaticStep["kind"]) => {
        if (kind === "save") {
            for (let i = 0; i < 3; i++)
                expected.palette[200 + i] = Number.parseInt(
                    color.slice(1 + 2 * i, 3 + 2 * i),
                    16,
                );
        } else expected.profile[54] = kind === "red" ? 0 : 1;
    };
    for (const earlier of canonical.steps.slice(0, ordinal))
        advance(earlier.kind);
    requireStatic(
        equalBytes(live.profile, expected.profile) &&
            equalBytes(live.palette, expected.palette),
    );
    advance(step!.kind);
    const selecting = step!.kind !== "save";
    const host = new Uint8Array(1032);
    if (selecting) {
        host.set([6, 3, 182, 0, 0, 0, 0, 0]);
        host.set(live.profile.subarray(8), 8);
        host[54] = step!.kind === "red" ? 0 : 1;
    } else {
        host.set([6, 8, 184, 0, 64, 0, 0, 0]);
        host.set(live.palette.subarray(8), 8);
        const rgb = Number.parseInt(color.slice(1), 16);
        host.set([rgb >>> 16, (rgb >>> 8) & 255, rgb & 255], 200);
    }
    // Verify all bytes independently in WebHID coordinates before dispatch.
    const payload = host.slice(1);
    requireStatic(
        host[0] === 6 &&
            payload.length === 1031 &&
            matches(
                payload,
                0,
                selecting
                    ? [3, 0xb6, 0, 0, 0, 0, 0]
                    : [8, 0xb8, 0, 0x40, 0, 0, 0],
            ),
    );
    for (let p = 7; p < 1031; p++) {
        const wanted = selecting
            ? p >= 261
                ? 0
                : p === 53
                  ? expected.profile[54]
                  : live.profile[p + 1]
            : p >= 199 && p <= 201
              ? expected.palette[p + 1]
              : live.palette[p + 1];
        requireStatic(payload[p] === wanted);
    }
    return { payload, expected };
}
