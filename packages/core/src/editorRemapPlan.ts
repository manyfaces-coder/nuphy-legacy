// SPDX-License-Identifier: GPL-3.0-or-later
// Internal, hardware-free planning for a single physical Mac End. No I/O or barrel export.
import { AIR75, type KeyboardMode } from "./descriptors.js";
import {
    prepareMockWrite,
    type simulateVerifiedWrite,
} from "./mockVerifiedWrite.js";
import {
    describeAir75Word,
    remapsFromKeymap,
    type RemapEntry,
} from "./remapDecode.js";
import { verifySnapshot } from "./snapshot.js";

type Code =
    | "model"
    | "mode"
    | "profile"
    | "protected"
    | "scope"
    | "raw"
    | "ambiguous"
    | "no-recovery"
    | "conflict";
export class RemapPlanError extends Error {
    override name = "RemapPlanError";
    constructor(
        readonly code: Code,
        readonly mode?: KeyboardMode,
        readonly slot?: number,
    ) {
        super(code);
    }
}
function reject(code: Code): never {
    throw new RemapPlanError(code);
}

// These are live named assignments from Config.marshall(), NOT a sparse file
// offered as an update. In particular both complete editor sections are required.
export interface EditorPlanInput {
    readonly model: string;
    readonly mode: KeyboardMode;
    readonly profile: Readonly<{
        keys: Readonly<Record<string, RemapEntry | string>>;
        mackeys: Readonly<Record<string, RemapEntry | string>>;
    }>;
}
type Tx = Awaited<ReturnType<typeof prepareMockWrite>>;
type Completed = Awaited<ReturnType<typeof simulateVerifiedWrite>>;
type Kind = "unchanged" | "assign" | "base" | "restore-read";
export interface EditorRemapPlan {
    readonly kind: Kind;
    readonly index: number;
    readonly before: number;
    readonly after: number;
    readonly changedWords: 0 | 1;
    readonly transaction: Tx;
}
const authenticForward = new WeakSet<EditorRemapPlan>();

// Read own enumerable data only. Reject ambiguous, malformed or incomplete
// editor input rather than normalizing away additional keys or modifiers.
function record(value: unknown): Record<string, unknown> {
    if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        ![null, Object.prototype].includes(Object.getPrototypeOf(value))
    )
        reject("profile");
    const out: Record<string, unknown> = Object.create(null);
    for (const k of Reflect.ownKeys(value)) {
        const d = Object.getOwnPropertyDescriptor(value, k)!;
        if (
            typeof k !== "string" ||
            !d.enumerable ||
            !Object.hasOwn(d, "value")
        )
            reject("ambiguous");
        out[k] = d.value;
    }
    return out;
}
function entry(value: unknown): RemapEntry {
    const e = typeof value === "string" ? { key: value } : record(value);
    if (Object.hasOwn(e, "raw")) {
        if (Object.keys(e).length !== 1) reject("ambiguous");
        const raw = e.raw;
        if (
            typeof raw !== "number" ||
            !Number.isSafeInteger(raw) ||
            raw < 0 ||
            raw > 0xffffffff ||
            Object.is(raw, -0)
        )
            reject("profile");
        return { raw };
    }
    if (Object.keys(e).some((k) => k !== "key" && k !== "modifiers"))
        reject("ambiguous");
    if (
        typeof e.key !== "string" ||
        !Object.hasOwn(AIR75.keycodesByKeyName, e.key)
    )
        reject("profile");
    if (!Object.hasOwn(e, "modifiers")) return { key: e.key };
    const mods = e.modifiers;
    if (!Array.isArray(mods) || Object.keys(mods).length !== mods.length)
        reject("profile");
    const names: string[] = [];
    for (let n = 0; n < mods.length; n++) {
        const name = Object.getOwnPropertyDescriptor(mods, n)?.value;
        if (
            typeof name !== "string" ||
            !Object.hasOwn(AIR75.modifiersByModifierName, name)
        )
            reject("profile");
        if (names.includes(name)) reject("ambiguous");
        names.push(name);
    }
    return names.length
        ? { key: e.key, modifiers: names.sort() }
        : { key: e.key };
}
function section(value: unknown, mode: KeyboardMode): Map<string, RemapEntry> {
    return new Map(
        Object.entries(record(value)).map(([k, v]) => {
            if (!Object.hasOwn(AIR75.indicesByKeyName[mode], k))
                reject("profile");
            return [k, entry(v)];
        }),
    );
}
function profile(value: unknown) {
    const p = record(value);
    if (
        Object.keys(p).length !== 2 ||
        !Object.hasOwn(p, "keys") ||
        !Object.hasOwn(p, "mackeys")
    )
        reject("profile");
    return { win: section(p.keys, "win"), mac: section(p.mackeys, "mac") };
}
function finish(transaction: Tx, kind: Kind): EditorRemapPlan {
    const index = AIR75.indicesByKeyName.mac.end!;
    const before = transaction.original.mac[index]!,
        after = transaction.intended.mac[index]!;
    // Verify the merge's result before giving anyone a reviewable transaction.
    for (const mode of ["win", "mac"] as const) {
        if (
            transaction.intended[mode].some(
                (w, i) =>
                    w !== transaction.original[mode][i] &&
                    !(mode === "mac" && i === index),
            )
        )
            reject("scope");
    }
    return Object.freeze({
        kind: before === after ? "unchanged" : kind,
        index,
        before,
        after,
        changedWords: before === after ? 0 : 1,
        transaction,
    });
}

export async function planEditorRemap(
    originalText: string,
    input: EditorPlanInput,
): Promise<EditorRemapPlan> {
    if (input?.model !== "Air75 V1") reject("model");
    if (input.mode !== "mac") reject("mode");
    // Copy and normalize the complete editor result before the first await.
    const draft = profile(input.profile);
    const original = await verifySnapshot(originalText);
    const index = AIR75.indicesByKeyName.mac.end!;
    let kind: Kind = "unchanged",
        target: RemapEntry | undefined;
    for (const mode of ["win", "mac"] as const) {
        const baseline = section(
            remapsFromKeymap(AIR75, original[mode], mode),
            mode,
        );
        if (
            mode === "mac" &&
            baseline.get("end") &&
            "raw" in baseline.get("end")!
        )
            reject("raw");
        for (const key of new Set([
            ...baseline.keys(),
            ...draft[mode].keys(),
        ])) {
            const a = baseline.get(key),
                b = draft[mode].get(key);
            if (JSON.stringify(a) === JSON.stringify(b)) continue;
            if (
                AIR75.indicesByKeyName[mode][key] ===
                AIR75.indicesByKeyName[mode].fn
            )
                reject("protected");
            if (mode !== "mac" || key !== "end") reject("scope");
            if (b && "raw" in b) reject("raw");
            kind = b ? "assign" : "base";
            // One explicit position, including removal. Never merge the UI export.
            target = b ?? { raw: AIR75.defaultKeymap.mac[index]! };
        }
    }
    const tx = await prepareMockWrite(
        originalText,
        JSON.stringify({ mackeys: target ? { end: target } : {} }),
        ["mac"],
    );
    const plan = finish(tx, kind);
    // Certain special codes reuse modifier bits. Reject non-round-tripping
    // intents rather than presenting a chord encoded as some other function.
    if (
        target &&
        "key" in target &&
        JSON.stringify(target) !==
            JSON.stringify(entry(describeAir75Word(plan.after)))
    )
        reject("ambiguous");
    authenticForward.add(plan);
    return plan;
}

export async function planEditorRestore(
    forward: EditorRemapPlan,
    completed: Completed,
    currentPairText: string,
): Promise<EditorRemapPlan> {
    if (
        !authenticForward.has(forward) ||
        !forward.changedWords ||
        !completed?.finalPairVerified ||
        completed.failure ||
        completed.modes?.mac !== "verified" ||
        completed.modes.win !== "untouched" ||
        completed.original !== forward.transaction.original ||
        completed.originalText !== forward.transaction.originalText
    )
        reject("no-recovery");
    const expected = forward.transaction.intended;
    const current = await verifySnapshot(currentPairText);
    // Condition for presenting recovery. The transaction checks both modes again
    // at confirmation, so drift between review and the simulated send also stops.
    for (const mode of ["win", "mac"] as const) {
        const slot = current[mode].findIndex((w, i) => w !== expected[mode][i]);
        if (slot !== -1) throw new RemapPlanError("conflict", mode, slot);
    }
    const tx = await prepareMockWrite(
        currentPairText,
        JSON.stringify({ mackeys: { end: { raw: forward.before } } }),
        ["mac"],
    );
    const reversed = finish(tx, "restore-read");
    for (const mode of ["win", "mac"] as const) {
        if (
            tx.intended[mode].some(
                (w, i) => w !== forward.transaction.original[mode][i],
            )
        )
            reject("conflict");
    }
    return reversed;
}
