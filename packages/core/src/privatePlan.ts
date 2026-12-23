// SPDX-License-Identifier: GPL-3.0-or-later
// Private beta, 2026-12-19. Pure, branded plans; no HID, YAML or simulator.
import { AIR75, type KeyboardMode } from "./descriptors.js";
import { remapsFromKeymap, type RemapEntry } from "./remapDecode.js";
import {
    createSnapshot,
    serializeSnapshot,
    verifySnapshot,
    type KeymapSnapshot,
} from "./snapshot.js";

type Code =
    | "mode"
    | "markers"
    | "profile"
    | "protected"
    | "ambiguous"
    | "raw"
    | "conflict"
    | "backup"
    | "no-recovery"
    | "plan";
function fail(code: Code): never {
    throw new Error(code);
}
const MODES = ["win", "mac"] as const;
export const PRIVATE_SNAPSHOT_MAX_BYTES = 65536;
const genuine = new WeakSet<PrivatePlan>();
type Diff = Readonly<{
    key: string;
    index: number;
    before: number;
    after: number;
}>;
export interface PrivatePlan {
    readonly kind: "apply" | "restore";
    readonly mode: KeyboardMode;
    readonly original: KeymapSnapshot;
    readonly intended: KeymapSnapshot;
    readonly diff: readonly Diff[];
}
export function assertPrivatePlan(plan: unknown): asserts plan is PrivatePlan {
    if (!genuine.has(plan as PrivatePlan)) fail("plan");
}

function plain(v: unknown): Record<string, unknown> {
    if (
        !v ||
        typeof v !== "object" ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(v))
    )
        fail("profile");
    const result: Record<string, unknown> = Object.create(null);
    for (const key of Reflect.ownKeys(v)) {
        const d = Object.getOwnPropertyDescriptor(v, key)!;
        if (
            typeof key !== "string" ||
            !d.enumerable ||
            !Object.hasOwn(d, "value")
        )
            fail("profile");
        result[key] = d.value;
    }
    return result;
}
function cleanEntry(v: unknown): RemapEntry {
    const e =
        typeof v === "string"
            ? ({ key: v } as Record<string, unknown>)
            : plain(v);
    if (Object.hasOwn(e, "raw")) {
        const raw = e.raw;
        if (
            Object.keys(e).length !== 1 ||
            typeof raw !== "number" ||
            !Number.isInteger(raw) ||
            raw < 0 ||
            raw > 0xffffffff ||
            Object.is(raw, -0)
        )
            fail("profile");
        return { raw };
    }
    if (
        Object.keys(e).some((k) => k !== "key" && k !== "modifiers") ||
        typeof e.key !== "string" ||
        !Object.hasOwn(AIR75.keycodesByKeyName, e.key)
    )
        fail("profile");
    if (!Object.hasOwn(e, "modifiers")) return { key: e.key };
    const m = e.modifiers;
    if (
        !Array.isArray(m) ||
        m.length > 4 ||
        Reflect.ownKeys(m).length !== m.length + 1
    )
        fail("profile");
    const mods: string[] = [];
    for (let i = 0; i < m.length; i++) {
        const k: unknown = Object.getOwnPropertyDescriptor(m, i)?.value;
        if (
            typeof k !== "string" ||
            !Object.hasOwn(AIR75.modifiersByModifierName, k) ||
            mods.includes(k)
        )
            fail("ambiguous");
        mods.push(k);
    }
    return mods.length
        ? { key: e.key, modifiers: mods.sort() }
        : { key: e.key };
}

function selectProfile(input: unknown, mode: KeyboardMode) {
    const p = plain(input);
    if (
        Object.keys(p).length !== 2 ||
        !Object.hasOwn(p, "keys") ||
        !Object.hasOwn(p, "mackeys")
    )
        fail("profile");
    const selected = plain(p[mode === "mac" ? "mackeys" : "keys"]);
    // Check the other section is a record, but never encode or apply its pending changes.
    plain(p[mode === "mac" ? "keys" : "mackeys"]);
    const entries = new Map<string, RemapEntry>();
    for (const [key, value] of Object.entries(selected)) {
        if (!Object.hasOwn(AIR75.indicesByKeyName[mode], key)) fail("profile");
        entries.set(key, cleanEntry(value));
    }
    return entries;
}

const bits = Object.entries(AIR75.modifiersByModifierName);
const unique = new Map<number, string | null>();
// Full inverse (including all special codes); "exact first" alone misses overlapping modifier bits.
for (const [key, base] of Object.entries(AIR75.keycodesByKeyName)) {
    for (let n = 0; n < 2 ** bits.length; n++) {
        let word = base;
        const names: string[] = [];
        bits.forEach(([name, bit], i) => {
            if (n & (1 << i)) {
                word = (word | bit) >>> 0;
                names.push(name);
            }
        });
        const signature = key + ":" + names.sort().join(",");
        unique.set(word, unique.has(word) ? null : signature);
    }
}
function ordinary(word: number, intended?: RemapEntry) {
    const signature = unique.get(word);
    if (signature === undefined) fail("raw");
    if (signature === null) fail("ambiguous");
    // Only ordinary keys/chords, not vendor-layer, Fn, RGB or other model functions.
    if (/^(fn|fnspace|backlight[a-z_]*|halo_[a-z_]*):/.test(signature))
        fail("protected");
    if (
        intended &&
        ("raw" in intended ||
            signature !==
                intended.key + ":" + (intended.modifiers ?? []).join(","))
    )
        fail("ambiguous");
}
function wordOf(entry: RemapEntry) {
    if ("raw" in entry) fail("raw");
    return (entry.modifiers ?? []).reduce(
        (w, m) => (w | AIR75.modifiersByModifierName[m]!) >>> 0,
        AIR75.keycodesByKeyName[entry.key]!,
    );
}
// These conservative Task 12B2 anchors limit eligibility; they do not establish firmware mode identity.
function markers(pair: KeymapSnapshot) {
    const code = AIR75.keycodesByKeyName;
    if (
        pair.win[11] !== code.lmeta ||
        pair.win[17] !== code.lalt ||
        pair.mac[11] !== code.lalt ||
        pair.mac[17] !== code.lmeta
    )
        fail("markers");
}
function bothEqual(a: KeymapSnapshot, b: KeymapSnapshot) {
    return MODES.every(
        (m) =>
            a[m].length === 256 &&
            b[m].length === 256 &&
            a[m].every((word, i) => b[m][i] === word),
    );
}
async function checked(s: KeymapSnapshot) {
    // Validate, digest and capture independent frozen arrays before issuing a branded plan.
    return verifySnapshot(await serializeSnapshot(s));
}
function seal(
    kind: PrivatePlan["kind"],
    mode: KeyboardMode,
    original: KeymapSnapshot,
    intended: KeymapSnapshot,
    diff: Diff[],
): PrivatePlan {
    markers(original);
    markers(intended);
    const approved = new Map(diff.map((d) => [d.index, d]));
    if (approved.size !== diff.length) fail("ambiguous");
    for (const m of MODES)
        for (let i = 0; i < 256; i++) {
            const a = original[m][i]!,
                b = intended[m][i]!,
                d = m === mode ? approved.get(i) : undefined;
            if (d ? a === b || d.before !== a || d.after !== b : a !== b)
                fail("conflict");
        }
    const plan = Object.freeze({
        kind,
        mode,
        original,
        intended,
        diff: Object.freeze(diff.map((d) => Object.freeze(d))),
    });
    genuine.add(plan);
    return plan;
}
export async function verifyPrivateBackup(
    text: string,
    baseline: KeymapSnapshot,
): Promise<KeymapSnapshot> {
    if (
        typeof text !== "string" ||
        text.length > PRIVATE_SNAPSHOT_MAX_BYTES ||
        new TextEncoder().encode(text).length > PRIVATE_SNAPSHOT_MAX_BYTES
    )
        fail("backup");
    try {
        return await verifySnapshot(text, baseline);
    } catch {
        return fail("backup");
    }
}
export async function planPrivateApply(
    original: KeymapSnapshot,
    mode: KeyboardMode,
    profile: unknown,
): Promise<PrivatePlan> {
    if (mode !== "win" && mode !== "mac") fail("mode");
    // Before the first await: take a structural snapshot of the selected draft.
    const draft = selectProfile(profile, mode);
    const from = await checked(original);
    markers(from);
    const named = remapsFromKeymap(AIR75, from[mode], mode);
    const indices = AIR75.indicesByKeyName[mode];
    const namedIndices = Object.values(indices);
    if (
        AIR75.keymapAliases.length ||
        namedIndices.length !== new Set(namedIndices).size ||
        namedIndices.some((i) => !Number.isInteger(i) || i < 0 || i >= 256)
    )
        fail("ambiguous");
    const next = [...from[mode]],
        diff: Diff[] = [];
    for (const key of new Set([...Object.keys(named), ...draft.keys()])) {
        const base = Object.hasOwn(named, key)
            ? cleanEntry(named[key])
            : undefined;
        const entry = draft.get(key);
        if (JSON.stringify(base) === JSON.stringify(entry)) continue;
        const index = indices[key]!;
        if (key === "fn" || key.startsWith("fn_") || index === indices.fn)
            fail("protected");
        const before = from[mode][index]!;
        const after = entry ? wordOf(entry) : AIR75.defaultKeymap[mode][index]!;
        if (after === before) {
            if (entry) ordinary(after, entry);
            continue;
        }
        if (index === 11 || index === 17) fail("markers");
        ordinary(before);
        ordinary(after, entry);
        next[index] = after;
        diff.push({ key, index, before, after });
    }
    const target = await createSnapshot(
        mode === "win" ? next : from.win,
        mode === "mac" ? next : from.mac,
    );
    return seal(
        "apply",
        mode,
        from,
        target,
        diff.sort((a, b) => a.index - b.index),
    );
}
export async function planPrivateRestore(
    forward: PrivatePlan,
    current: KeymapSnapshot,
): Promise<PrivatePlan> {
    assertPrivatePlan(forward);
    if (forward.kind !== "apply" || !forward.diff.length) fail("no-recovery");
    const now = await checked(current);
    if (!bothEqual(now, forward.intended)) fail("conflict");
    return seal(
        "restore",
        forward.mode,
        now,
        forward.original,
        forward.diff.map((d) => ({ ...d, before: d.after, after: d.before })),
    );
}
