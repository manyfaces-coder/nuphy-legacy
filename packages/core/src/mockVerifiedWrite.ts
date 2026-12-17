// SPDX-License-Identifier: GPL-3.0-or-later
// Task 06: simulation seam only. Not exported or connected to any HID path.
import { AIR75, type KeyboardMode, type PerMode } from "./descriptors.js";
import { ConfigError } from "./errors.js";
import { buildSetKeymapReport, parseKeymapReport } from "./protocol.js";
import { verifySnapshot, type KeymapSnapshot } from "./snapshot.js";
import {
    previewAir75Profile,
    type PreviewStrategy,
    type ValidateOptions,
} from "./yamlConfig.js";

const allModes = ["win", "mac"] as const;

interface Plan {
    readonly original: KeymapSnapshot;
    readonly originalText: string;
    readonly selected: readonly KeyboardMode[];
    readonly intended: PerMode<readonly number[]>;
}

const prepared = new WeakSet<Plan>();

/** Prepare exactly the reviewed preview against the preserved full snapshot. */
export async function prepareMockWrite(
    originalText: string,
    profileText: string,
    modes: readonly KeyboardMode[],
    options: ValidateOptions & { strategy?: PreviewStrategy } = {},
): Promise<Plan> {
    const selected = Object.freeze([...modes]);
    if (
        selected.length === 0 ||
        selected.some((mode) => !allModes.includes(mode)) ||
        new Set(selected).size !== selected.length
    ) {
        throw new ConfigError("Select one or both distinct keyboard modes.");
    }
    const { strategy = "merge", ...validation } = options;
    const scope =
        selected.length === 2 ? "replace-both" : `replace-${selected[0]}`;
    if (strategy !== "merge" && strategy !== scope) {
        throw new ConfigError(
            "Replacement preview and selected modes must match.",
        );
    }
    const original = await verifySnapshot(originalText);
    const rows = await previewAir75Profile(originalText, profileText, {
        ...validation,
        strategy,
    });
    const intended = { win: original.win, mac: original.mac };
    for (const mode of selected) {
        const words = [...original[mode]];
        for (const { index, after } of rows[mode]) {
            if (index === AIR75.indicesByKeyName[mode].fn) {
                throw new ConfigError(
                    "The protected Fn slot cannot be changed.",
                );
            }
            words[index] = after;
        }
        intended[mode] = Object.freeze(words);
    }
    const plan = Object.freeze({
        original,
        originalText,
        selected,
        intended: Object.freeze(intended),
    });
    prepared.add(plan);
    return plan;
}

interface MockSession {
    /** Keep the same device key across handles and session generations. */
    readonly device: symbol;
    readonly generation: symbol;
}

interface MockIdentity extends MockSession {
    readonly model: "Air75 V1";
    readonly eligible: boolean;
}

interface MockRead extends MockSession {
    readonly mode: KeyboardMode;
    readonly request: symbol;
    readonly report: Uint8Array;
}

/**
 * Fault-injection contract. Provenance labels are supplied by simulations;
 * real GET frames do not currently establish any of these labels.
 */
export interface MockAir75Port {
    readonly identity: () => MockIdentity | null;
    readonly read: (mode: KeyboardMode, request: symbol) => Promise<MockRead>;
    readonly send: (mode: KeyboardMode, report: Uint8Array) => Promise<void>;
}

type ModeOutcome = "untouched" | "unchanged" | "uncertain" | "verified";
type Stage = "preflight" | "send" | "readback" | "final-audit";
type Reason =
    | "overlap"
    | "ineligible-session"
    | "read-failed"
    | "wrong-provenance"
    | "invalid-report"
    | "baseline-mismatch"
    | "send-failed"
    | "readback-mismatch";
type Failure = Readonly<{
    stage: Stage;
    reason: Reason;
    mode?: KeyboardMode;
    slot?: number;
}>;

const busy = new Set<symbol>();

function firstDifference(before: readonly number[], after: readonly number[]) {
    return before.findIndex((word, slot) => word !== after[slot]);
}

/** Simulate one explicitly confirmed plan. Never retry or restore automatically. */
export async function simulateVerifiedWrite(
    port: MockAir75Port,
    plan: Plan,
    confirmation: MockSession & { readonly plan: Plan },
) {
    if (!prepared.has(plan) || confirmation.plan !== plan) {
        throw new ConfigError("Confirm this exact prepared plan.");
    }
    const { device, generation } = confirmation;
    if (typeof device !== "symbol" || typeof generation !== "symbol") {
        throw new ConfigError("Confirm an exact mock device and session.");
    }
    const modes: Record<KeyboardMode, ModeOutcome> = {
        win: "untouched",
        mac: "untouched",
    };
    const result = (failure?: Failure) =>
        Object.freeze({
            original: plan.original,
            originalText: plan.originalText,
            modes: Object.freeze(modes),
            finalPairVerified: failure === undefined,
            failure: failure && Object.freeze(failure),
        });
    const eligible = () => {
        try {
            const active = port.identity();
            return (
                active?.eligible === true &&
                active.model === "Air75 V1" &&
                active.device === device &&
                active.generation === generation
            );
        } catch {
            return false;
        }
    };
    if (busy.has(device))
        return result({ stage: "preflight", reason: "overlap" });
    busy.add(device);
    try {
        async function check(
            mode: KeyboardMode,
            stage: Exclude<Stage, "send">,
            expected: readonly number[],
        ): Promise<Failure | undefined> {
            if (!eligible())
                return { mode, stage, reason: "ineligible-session" };
            const request = Symbol();
            let read: MockRead;
            try {
                read = await port.read(mode, request);
            } catch {
                return {
                    mode,
                    stage,
                    reason: eligible() ? "read-failed" : "ineligible-session",
                };
            }
            if (!eligible())
                return { mode, stage, reason: "ineligible-session" };
            if (
                !read ||
                read.mode !== mode ||
                read.request !== request ||
                read.device !== device ||
                read.generation !== generation
            )
                return { mode, stage, reason: "wrong-provenance" };
            let actual: number[];
            try {
                actual = parseKeymapReport(read.report);
            } catch {
                return { mode, stage, reason: "invalid-report" };
            }
            const slot = firstDifference(expected, actual);
            if (slot !== -1)
                return {
                    mode,
                    stage,
                    slot,
                    reason:
                        stage === "preflight"
                            ? "baseline-mismatch"
                            : "readback-mismatch",
                };
        }

        // Check the complete original in both modes before issuing any send.
        for (const mode of allModes) {
            const fault = await check(mode, "preflight", plan.original[mode]);
            if (fault) return result(fault);
        }
        for (const mode of plan.selected) {
            // Refresh this mode before sending or reporting a verified no-op.
            const fault = await check(mode, "preflight", plan.original[mode]);
            if (fault) return result(fault);
            if (!eligible())
                return result({
                    mode,
                    stage: "preflight",
                    reason: "ineligible-session",
                });

            if (firstDifference(plan.original[mode], plan.intended[mode]) < 0) {
                modes[mode] = "unchanged";
                continue;
            }

            const report = buildSetKeymapReport(
                AIR75,
                mode,
                plan.intended[mode],
            );
            modes[mode] = "uncertain"; // A rejected send can still have changed the map.
            try {
                await port.send(mode, report);
            } catch {
                return result({
                    mode,
                    stage: "send",
                    reason: eligible() ? "send-failed" : "ineligible-session",
                });
            }
            const unverified = await check(
                mode,
                "readback",
                plan.intended[mode],
            );
            if (unverified) return result(unverified);
            if (!eligible())
                return result({
                    mode,
                    stage: "readback",
                    reason: "ineligible-session",
                });
            modes[mode] = "verified";
        }
        // A later send may affect the other mode, even if not selected. Audit
        // the final pair separately without erasing earlier checkpoint facts.
        for (const mode of allModes) {
            const fault = await check(mode, "final-audit", plan.intended[mode]);
            if (fault) return result(fault);
            if (!eligible())
                return result({
                    mode,
                    stage: "final-audit",
                    reason: "ineligible-session",
                });
        }
        return result();
    } finally {
        busy.delete(device);
    }
}
