// SPDX-License-Identifier: GPL-3.0-or-later
// 2026-12-19. Selected only by the private entry at build time.
import {
    staticPlan,
    preset,
    equalBytes,
    type StaticAction,
    type StaticPlan,
    type StaticState,
} from "@nuphy-legacy/core/private-static";
import {
    type PaletteCopy,
    retainPalette,
    verifyLocal,
    deletePalette,
} from "./privatePalette.js";
export {
    paletteBackups,
    exportPalette,
    paletteStorageChanged,
} from "./privatePalette.js";
import type { ConnectionAttempt } from "./connection.js";
import { beginReceipt, type ReceiptLog } from "./privateReceipt.js";
import { compareLightingReportSizes } from "./rgbReportSizes.js";
import {
    AIR75,
    USAGE,
    USAGE_PAGE,
    VENDOR_ID,
    PRODUCT_ID,
    parseYamlEditorProfile,
    remapsFromKeymap,
    serializeSnapshot,
    type Air75BracketIds,
    type KeyboardMode,
    type KeymapSnapshot,
} from "@nuphy-legacy/core";
import {
    planPrivateApply,
    planPrivateRestore,
    verifyPrivateBackup,
    type PrivatePlan,
} from "@nuphy-legacy/core/private-plan";
import {
    diagnosticFailure,
    cancelDeviceOperations,
    type DiagnosticSequence,
} from "./webHidTransport.js";
import {
    readPrivateDiagnostic,
    readPrivatePair,
    privateHandleReserved,
    runPrivatePlan,
    runPrivateStatic,
    checkPrivateDevice,
    privateError,
    type PrivateObservation,
} from "./privateHid.js";

// Pure UI/file helpers, plus the ordinary hard-deny compatibility methods.
// No ordinary connected-device or mutation capability is shared.
export {
    compareProfileFiles,
    checkSnapshot,
    describeAir75Word,
    serializeAir75Profile,
    AmbiguousBracketsError,
    ProtectedFnError,
    ReplacementError,
    WRITES_DISABLED,
    diagnosticOrder,
    writeConfig,
    setLighting,
} from "./bridge.js";

let selected: HIDDevice | null = null;
let generation = 0,
    revision = 0,
    busy = false,
    stopped = false;
let baseline: PrivateObservation | null = null,
    current: PrivateObservation | null = null;
let originalText: string | null = null,
    downloaded = false;
let reviewed: PrivatePlan | null = null,
    forward: PrivatePlan | null = null;
const disconnectedIn = new WeakMap<HIDDevice, number>();
function local() {
    if (
        typeof location === "undefined" ||
        !["http:", "https:"].includes(location.protocol) ||
        !["127.0.0.1", "localhost", "[::1]"].includes(location.hostname) ||
        globalThis.isSecureContext !== true
    )
        privateError("origin");
}
export const currentSession = () => generation;
export const isSupported = () =>
    typeof navigator !== "undefined" && "hid" in navigator;
let activeReceipt: ReceiptLog | undefined;
export function invalidatePrivateReview() {
    activeReceipt?.interrupt();
    rgbReview = null;
    rgbState = null;
    localCopy = null;
    issued = pendingSave = null;
    revision++;
    reviewed = null;
}
export function invalidateKeyboard() {
    invalidatePrivateReview();
    if (selected) cancelDeviceOperations(selected);
    generation++;
    selected = null;
    baseline = current = null;
    originalText = null;
    downloaded = false;
    forward = null;
    // Never clear 'busy' while a previous call is unwinding. 'stopped' is page-lifetime.
}
export function disconnect(d: HIDDevice) {
    disconnectedIn.set(d, generation);
    if (d !== selected) return false;
    invalidateKeyboard();
    return true;
}
export async function connect(trace?: ConnectionAttempt) {
    trace?.at("session");
    local();
    if (busy) {
        trace?.fail("busy");
        privateError("busy");
    }
    if (stopped) privateError("stopped");
    invalidateKeyboard();
    const token = generation;
    trace?.at("chooser");
    const devices = await navigator.hid.requestDevice({
        filters: [
            {
                vendorId: VENDOR_ID,
                productId: PRODUCT_ID,
                usagePage: USAGE_PAGE,
                usage: USAGE,
            },
        ],
    });
    trace?.at("selection");
    if (token !== generation) {
        trace?.fail("stale");
        privateError("stale");
    }
    const candidates = devices.filter((d) =>
        d.collections.some(
            (c) => c.usagePage === USAGE_PAGE && c.usage === USAGE,
        ),
    );
    if (candidates.length > 1) {
        trace?.fail("ambiguous");
        privateError("selection");
    }
    const device = candidates[0];
    if (!device) {
        trace?.fail(devices.length ? "unsupported" : "empty");
        return null;
    }
    if (disconnectedIn.get(device) === token) {
        trace?.fail("disconnected");
        throw new Error(
            "Keyboard disconnected during selection. Choose it again.",
        );
    }
    checkPrivateDevice(device, trace);
    selected = device;
    return { info: "NuPhy Air75", kind: "Air75" };
}
function deviceNow() {
    local();
    return selected ?? privateError("selection");
}
function stable(d: HIDDevice, gen: number) {
    local();
    if (d !== selected || gen !== generation) privateError("stale");
}
function sameSnapshot(a: KeymapSnapshot, b: KeymapSnapshot) {
    return (["win", "mac"] as const).every(
        (m) =>
            a[m].length === 256 &&
            b[m].length === 256 &&
            a[m].every((v, i) => v === b[m][i]),
    );
}
function asProfile(s: KeymapSnapshot) {
    return {
        keys: remapsFromKeymap(AIR75, s.win, "win"),
        mackeys: remapsFromKeymap(AIR75, s.mac, "mac"),
    };
}

export function validateConfig(text: string, ids?: Air75BracketIds) {
    deviceNow();
    return parseYamlEditorProfile(AIR75, text, { air75BracketIds: ids });
}
export function currentPrivateRemaps() {
    return current ? asProfile(current.snapshot) : null;
}
export function privateStatus() {
    return {
        canRestore: !!forward && !stopped,
        stopped,
        busy,
        restoreMode: forward?.mode ?? null,
    };
}
export async function readCurrentRemaps(trace?: ConnectionAttempt) {
    if (!selected) return null;
    if (busy) {
        trace?.fail("busy");
        privateError("busy");
    }
    const d = deviceNow(),
        gen = generation,
        guard = () => stable(d, gen);
    busy = true;
    try {
        invalidatePrivateReview();
        const observation = await readPrivatePair(
            d,
            guard,
            baseline?.headers,
            trace,
        );
        trace?.at("pair");
        guard();
        // Refresh is read-only; never silently rebase an old draft or change a recovery target.
        if (current && !sameSnapshot(current.snapshot, observation.snapshot))
            privateError("baseline");
        baseline ??= observation;
        current = observation;
        return asProfile(observation.snapshot);
    } finally {
        busy = false;
    }
}
export async function exportSnapshot() {
    if (!baseline) privateError("baseline");
    if (busy) privateError("busy");
    const d = deviceNow(),
        gen = generation,
        saved = baseline;
    invalidatePrivateReview();
    const text = await serializeSnapshot(saved.snapshot);
    stable(d, gen);
    if (saved !== baseline) privateError("stale");
    originalText = text;
    return text;
}
export function markPrivateDownloadIssued(text: string) {
    if (busy) privateError("busy");
    if (!baseline || !originalText || text !== originalText)
        privateError("backup");
    invalidatePrivateReview();
    downloaded = true;
}

/** Inspect only browser metadata for the private session. No device I/O. */
export function inspectRgbReportSizes() {
    return selected && current
        ? compareLightingReportSizes(selected.collections)
        : null;
}

export async function diagnoseReads(
    signal: AbortSignal,
    seq: DiagnosticSequence = "win",
) {
    if (!selected) return diagnosticFailure("not-connected", 0, seq);
    if (busy || privateHandleReserved(selected))
        return diagnosticFailure("busy", 0, seq);
    const gen = generation,
        d = deviceNow();
    busy = true;
    try {
        invalidatePrivateReview();
        const r = await readPrivateDiagnostic(
            d,
            () => stable(d, gen),
            signal,
            seq,
        );
        return gen === generation && d === selected && !signal.aborted
            ? r
            : diagnosticFailure("session-ended", r.completed, seq);
    } catch (e) {
        return diagnosticFailure(
            e instanceof Error && e.message === "busy" ? "busy" : "read-failed",
            0,
            seq,
        );
    } finally {
        busy = false;
    }
}

export async function preparePrivateReview(
    kind: "apply" | "restore",
    mode: KeyboardMode,
    profile: unknown,
    backupText: string,
) {
    if (busy) privateError("busy");
    if (stopped) privateError("stopped");
    invalidatePrivateReview();
    const d = deviceNow(),
        gen = generation,
        rev = revision;
    const base = baseline,
        now = current,
        prior = forward;
    if (!base || !now) privateError("baseline");
    if (!downloaded) privateError("backup");
    if (mode !== "mac" && mode !== "win") privateError("mode");
    if (kind !== "apply" && kind !== "restore") privateError("restore");
    if (
        (kind === "restore" && (!prior || mode !== prior.mode)) ||
        (kind === "apply" && prior)
    )
        privateError("restore");
    const check = () => {
        stable(d, gen);
        if (
            revision !== rev ||
            current !== now ||
            baseline !== base ||
            forward !== prior ||
            stopped
        )
            privateError("stale");
    };
    busy = true;
    try {
        await verifyPrivateBackup(backupText, base.snapshot);
        check();
        let plan: PrivatePlan;
        if (kind === "restore" && prior) {
            const reread = await readPrivatePair(d, check, base.headers);
            check();
            plan = await planPrivateRestore(prior, reread.snapshot);
        } else {
            plan = await planPrivateApply(now.snapshot, mode, profile);
        }
        check();
        reviewed = plan;
        return plan;
    } finally {
        busy = false;
    }
}

export type Confirmation = {
    status: "matched" | "not-attempted" | "uncertain";
    code: string;
};
export async function confirmPrivateReview(
    plan: PrivatePlan,
): Promise<Confirmation> {
    const no = (code: string): Confirmation => ({
        status: "not-attempted",
        code,
    });
    if (stopped) return no("stopped");
    if (busy) return no("busy");
    if (!plan || plan !== reviewed || !current || !selected || !downloaded)
        return no("stale");
    reviewed = null; // Single use, synchronously before the first await.
    if (!plan.diff.length) return no("no-change");
    const d = selected,
        gen = generation,
        rev = revision,
        now = current;
    const guard = () => {
        stable(d, gen);
        if (revision !== rev || current !== now || stopped)
            privateError("stale");
    };
    busy = true;
    try {
        const result = await runPrivatePlan(d, plan, now, guard);
        if (result.status === "matched") {
            try {
                guard();
            } catch {
                stopped = true;
                return { status: "uncertain", code: "stale" };
            }
            current = result.observed;
            forward = plan.kind === "apply" ? plan : null;
        } else if (result.status === "uncertain") {
            stopped = true;
            forward = null;
        }
        return { status: result.status, code: result.code };
    } finally {
        busy = false;
    }
}

// The UI receives only a projection. The file is comparison evidence, never input
// to the transaction. Reviews are single-use capabilities tied to this read.
export function stopStatic() {
    invalidatePrivateReview();
    stopped = true;
}
let localCopy: PaletteCopy | null = null;
let rgbState: StaticState | null = null,
    rgbReview: StaticPlan | null = null,
    issued: StaticPlan | null = null,
    pendingSave: StaticPlan | null = null;
export function rgbAvailable() {
    return (
        !!selected &&
        !!current &&
        !!baseline &&
        !busy &&
        !stopped &&
        !forward &&
        !reviewed
    );
}
export function discardRgbReview() {
    revision++;
    localCopy = null;
    rgbReview = issued = pendingSave = null;
}
export function prepareStatic(action: StaticAction, color: string) {
    deviceNow();
    if (!rgbAvailable() || !rgbState) privateError("stale");
    discardRgbReview();
    const plan = staticPlan(rgbState, action, color);
    if (!plan.replace) rgbReview = plan;
    else pendingSave = plan;
    return plan;
}
function pendingPalette(plan: StaticPlan) {
    deviceNow();
    if (
        !rgbAvailable() ||
        !rgbState ||
        !plan ||
        !plan.replace ||
        pendingSave !== plan ||
        issued ||
        rgbReview
    )
        privateError("stale");
    return rgbState.palette;
}
export async function saveLocalPalette(plan: StaticPlan) {
    const original = pendingPalette(plan);
    const guard = () => {
        if (pendingPalette(plan) !== original) privateError("stale");
    };
    const copy = await retainPalette(original, guard);
    guard();
    pendingSave = null;
    localCopy = copy;
    rgbReview = plan;
}
export function removePalette(key: string) {
    if (busy || rgbReview || pendingSave || issued) privateError("busy");
    deletePalette(key);
}
export function paletteCopy(plan: StaticPlan) {
    const palette = pendingPalette(plan);
    pendingSave = null;
    issued = plan;
    return new Blob([palette.slice()], {
        type: "application/octet-stream",
    });
}
export async function checkPaletteCopy(plan: StaticPlan, file: File) {
    const state = rgbState;
    if (!rgbAvailable() || !state || !plan || issued !== plan || !plan.replace)
        privateError("stale");
    issued = null;
    const rev = revision;
    if (
        file.size !== 1032 ||
        !equalBytes(new Uint8Array(await file.arrayBuffer()), state.palette)
    )
        privateError("backup");
    if (!rgbAvailable() || state !== rgbState || revision !== rev)
        privateError("stale");
    rgbReview = plan;
}
type StaticReply =
    | { status: "matched"; live: ReturnType<typeof preset> }
    | {
          status: "not-attempted" | "uncertain";
          stage: string;
          verified: number;
          dispatched: number;
      };
const stale = (): StaticReply => ({
    status: "not-attempted",
    stage: "stale",
    verified: 0,
    dispatched: 0,
});
export function readStatic(): Promise<StaticReply> {
    return transactStatic();
}
export function confirmStatic(plan: StaticPlan): Promise<StaticReply> {
    if (!plan || plan !== rgbReview || !rgbState)
        return Promise.resolve(stale());
    const base = rgbState,
        copy = localCopy;
    return transactStatic({
        plan,
        base,
        log: beginReceipt(plan),
        checkBackup() {
            if (copy) verifyLocal(copy, base.palette);
        },
    });
}
async function transactStatic(edit?: {
    log: ReceiptLog;
    checkBackup: () => void;
    plan: StaticPlan;
    base: StaticState;
}): Promise<StaticReply> {
    if (!selected || !current || !rgbAvailable()) return stale();
    const d = selected,
        now = current,
        gen = generation;
    invalidatePrivateReview();
    const rev = revision;
    const guard = () => {
        stable(d, gen);
        if (
            revision !== rev ||
            current !== now ||
            stopped ||
            forward ||
            reviewed ||
            document.visibilityState !== "visible"
        )
            privateError("stale");
    };
    busy = true;
    activeReceipt = edit?.log;
    let verified = 0,
        dispatched = 0;
    try {
        const result = await runPrivateStatic(d, now, guard, edit);
        verified = result.verified;
        dispatched = result.dispatched;
        if (result.status === "matched") {
            guard();
            if (edit && !edit.log.finish("matched", "close")) {
                stopped = true;
                return {
                    status: "uncertain",
                    stage: "receipt",
                    verified,
                    dispatched,
                };
            }
            rgbState = result.state;
            return { status: "matched", live: preset(rgbState) };
        }
        if (edit)
            edit.log.finish(result.status, result.stage, dispatched, verified);
        if (result.status === "uncertain" || result.stage.startsWith("receipt"))
            stopped = true;
        return result;
    } catch {
        stopped = true;
        edit?.log.finish("uncertain", "session", dispatched, verified);
        return { status: "uncertain", stage: "session", verified, dispatched };
    } finally {
        activeReceipt = undefined;
        busy = false;
    }
}
