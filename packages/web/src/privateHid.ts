// SPDX-License-Identifier: GPL-3.0-or-later
// 2026-12-19: private entry only. No raw report / channel escapes this module.
import {
    checkPalette,
    checkProfile,
    equalBytes,
    prepareTransfer,
    type StaticState,
    type StaticPlan,
} from "@nuphy-legacy/core/private-static";
import type { Admission, ConnectionAttempt } from "./connection.js";
import {
    AIR75,
    PRODUCT_ID,
    VENDOR_ID,
    USAGE,
    USAGE_PAGE,
    buildGetKeymapRequest,
    buildSetKeymapReport,
    parseKeymapReport,
    createSnapshot,
    type KeymapSnapshot,
    type KeyboardMode,
} from "@nuphy-legacy/core";
import {
    assertPrivatePlan,
    type PrivatePlan,
} from "@nuphy-legacy/core/private-plan";

import {
    diagnoseKeymapReads,
    type DiagnosticSequence,
} from "./webHidTransport.js";

export function privateError(code: string): never {
    throw new Error(code);
}
type Guard = () => void;
const modes = ["win", "mac"] as const;
const tag = { win: 0xd8, mac: 0xd4 } as const;
const same = (a: readonly number[], b: readonly number[]) =>
    a.length === b.length && a.every((v, i) => v === b[i]);

export function checkPrivateDevice(d: HIDDevice, trace?: ConnectionAttempt) {
    if (
        d.vendorId !== VENDOR_ID ||
        d.productId !== PRODUCT_ID ||
        d.productName !== "Air75"
    ) {
        if (trace) trace.admission = "device";
        trace?.fail("unsupported");
        privateError("device");
    }
    // 2026-12-20, 13F2. Inspect one tree per check. Feature report IDs
    // must each be unique on this handle, even across unrelated collections.
    const roots = d.collections;
    type Slot = { vendor: boolean; bits: number };
    const slots = new Map<number, Slot[]>([
        [5, []],
        [6, []],
    ]);
    let vendors = 0;
    const labels: string[] = [];
    const scan = (c: HIDCollectionInfo, top: boolean) => {
        const vendor = top && c.usagePage === USAGE_PAGE && c.usage === USAGE;
        if (vendor) vendors++;
        const sizes: string[] = [];
        for (const report of c.featureReports ?? []) {
            const id = report.reportId;
            if (id !== 5 && id !== 6) continue;
            let bits = 0;
            for (const item of report.items ?? []) {
                const size = item.reportSize;
                const count = item.reportCount;
                if (
                    typeof size !== "number" ||
                    typeof count !== "number" ||
                    !Number.isSafeInteger(size) ||
                    !Number.isSafeInteger(count) ||
                    size <= 0 ||
                    count <= 0
                ) {
                    bits = 0;
                    break;
                }
                bits += size * count;
            }
            slots.get(id)!.push({ vendor, bits });
            const length =
                !Number.isSafeInteger(bits) || bits <= 0
                    ? "?"
                    : bits % 8 === 0
                      ? bits / 8 + "B"
                      : bits + "b";
            sizes.push(id + "=" + length);
        }
        if (vendor || sizes.length) {
            const kind = vendor ? "V" : top ? "X" : "N";
            labels.push(kind + "[" + (sizes.join(",") || "-") + "]");
        }
        for (const child of c.children ?? []) scan(child, false);
    };
    for (const root of roots) scan(root, true);
    const reject = (code: Admission): never => {
        if (trace) trace.admission = code;
        trace?.fail(
            code.startsWith("hid-shared") ? "ambiguous" : "unsupported",
        );
        // Descriptor metadata only. No names, serial numbers or payloads.
        const detail = labels.join(" ");
        const hidLayout =
            "V" +
            vendors +
            "/" +
            roots.length +
            " " +
            (detail.length > 144 ? detail.slice(0, 141) + "..." : detail);
        throw Object.assign(new Error(code), { hidLayout: hidLayout.trim() });
    };
    if (!vendors) reject("hid-collection");
    for (const [id, bytes] of [
        [5, 5],
        [6, 1031],
    ] as const) {
        const matches = slots.get(id)!;
        if (matches.length > 1)
            reject(id === 5 ? "hid-shared-5" : "hid-shared-6");
        if (!matches[0]?.vendor)
            reject(id === 5 ? "hid-report-5" : "hid-report-6");
        if (matches[0]!.bits !== bytes * 8)
            reject(id === 5 ? "hid-size-5" : "hid-size-6");
    }
}

const reservations = new WeakSet<HIDDevice>();
export function privateHandleReserved(device: HIDDevice): boolean {
    return reservations.has(device) || device.opened;
}
// Deadline is for the UI, not permission to reuse a possibly pending native handle.
// Actual work retains its reservation until the pending browser call and cleanup finish.
async function reserved<T>(
    d: HIDDevice,
    guard: Guard,
    work: (
        check: (beforeSend?: boolean) => void,
        expiration: AbortSignal,
    ) => Promise<T>,
    trace?: ConnectionAttempt,
): Promise<T> {
    checkPrivateDevice(d);
    guard();
    if (reservations.has(d) || d.opened) {
        trace?.fail("busy");
        privateError("busy");
    }
    // Per-origin Web Locks coordinate separate handles in different tabs of this
    // beta; never queue a stale consent. This is NOT an OS or cross-origin mutex.
    const locks = navigator.locks;
    if (!locks || typeof locks.request !== "function") {
        trace?.fail("lock-unavailable");
        privateError("lock-unavailable");
    }
    reservations.add(d);
    const expiration = new AbortController();
    let expired = false;
    const end = performance.now() + 6000,
        wall = Date.now() + 6000;
    const checkDeadline = () => {
        if (expired || performance.now() >= end || Date.now() >= wall)
            privateError("timeout");
    };
    const check = (beforeSend = false) => {
        checkDeadline();
        guard();
        checkPrivateDevice(d);
        if (beforeSend) {
            if (!d.opened) privateError("closed");
            checkDeadline();
        }
    };
    let timer: ReturnType<typeof setTimeout>;
    const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            expired = true;
            trace?.fail("timeout");
            expiration.abort();
            reject(new Error("timeout"));
        }, 6000);
    });
    const worker = (async () => {
        try {
            check();
            return await locks.request(
                "nuphy-legacy-private-air75-keymaps-v1",
                { mode: "exclusive", ifAvailable: true },
                async (lock) => {
                    if (!lock) {
                        trace?.fail("busy");
                        privateError("busy");
                    }
                    check();
                    // Retain the origin lock until real cleanup, even if the UI
                    // deadline has already expired while a native promise is pending.
                    return await work(check, expiration.signal);
                },
            );
        } finally {
            reservations.delete(d);
        }
    })();
    try {
        return await Promise.race([worker, deadline]);
    } finally {
        clearTimeout(timer!);
    }
}

async function frame(
    d: HIDDevice,
    mode: KeyboardMode,
    check: Guard,
    trace?: ConnectionAttempt,
) {
    check();
    trace?.at("request", mode);
    const req = buildGetKeymapRequest(AIR75, mode);
    if (!same([...req], [5, 0x84, tag[mode], 0, 0, 0])) privateError("frame");
    await d.sendFeatureReport(5, Uint8Array.from(req.subarray(1)));
    check();
    trace?.at("receive", mode);
    const view = await d.receiveFeatureReport(6);
    check();
    trace?.at("validation", mode);
    if (view.byteLength !== 1032) {
        trace?.fail("invalid-data");
        privateError("frame");
    }
    const bytes = new Uint8Array(
        view.buffer,
        view.byteOffset,
        view.byteLength,
    ).slice();
    if (bytes[0] !== 6) {
        trace?.fail("invalid-data");
        privateError("frame");
    }
    return {
        words: parseKeymapReport(bytes),
        header: Object.freeze([...bytes.subarray(1, 8)]),
    };
}

type Headers = Readonly<Record<KeyboardMode, readonly number[]>>;
export interface PrivateObservation {
    readonly snapshot: KeymapSnapshot;
    readonly headers: Headers;
}
async function pair(
    d: HIDDevice,
    check: Guard,
    expected?: Headers,
    trace?: ConnectionAttempt,
): Promise<PrivateObservation> {
    const win = await frame(d, "win", check, trace),
        mac = await frame(d, "mac", check, trace);
    trace?.at("pair");
    const headers = Object.freeze({ win: win.header, mac: mac.header });
    // Owner's previously observed geometry, NOT a firmware mode/sequence identifier.
    // The two groups differed at absolute offset 2 alone. Refuse another pattern.
    if (!win.header.every((b, i) => (i === 1) === (b !== mac.header[i]))) {
        trace?.fail("invalid-data");
        privateError("frame");
    }
    if (expected && modes.some((m) => !same(expected[m], headers[m])))
        privateError("frame");
    const snapshot = await createSnapshot(win.words, mac.words);
    check();
    return Object.freeze({ snapshot, headers });
}

async function opened<T>(
    d: HIDDevice,
    check: Guard,
    work: () => Promise<T>,
    trace?: ConnectionAttempt,
): Promise<T> {
    check();
    trace?.at("open");
    await d.open();
    try {
        check();
        return await work();
    } catch (error) {
        trace?.caught(error);
        throw error;
    } finally {
        trace?.at("close");
        try {
            await d.close();
        } catch (error) {
            trace?.closing(error);
            throw error;
        }
        check();
    }
}
export function readPrivatePair(
    d: HIDDevice,
    guard: Guard,
    expected?: Headers,
    trace?: ConnectionAttempt,
) {
    return reserved(
        d,
        guard,
        (check) =>
            opened(d, check, () => pair(d, check, expected, trace), trace),
        trace,
    );
}

export function readPrivateDiagnostic(
    d: HIDDevice,
    guard: Guard,
    signal: AbortSignal,
    sequence: DiagnosticSequence,
) {
    return reserved(d, guard, async (check, expiration) => {
        const controller = new AbortController();
        const cancel = () => controller.abort();
        signal.addEventListener("abort", cancel);
        expiration.addEventListener("abort", cancel);
        try {
            if (signal.aborted || expiration.aborted) cancel();
            check();
            const result = await diagnoseKeymapReads(
                d,
                controller.signal,
                sequence,
            );
            check();
            return result;
        } finally {
            signal.removeEventListener("abort", cancel);
            expiration.removeEventListener("abort", cancel);
        }
    });
}

function comparePair(
    actual: KeymapSnapshot,
    expected: KeymapSnapshot,
    reason: string,
) {
    if (modes.some((m) => !same(actual[m], expected[m]))) privateError(reason);
}

export type PrivateOutcome =
    | { status: "matched"; code: "matched"; observed: PrivateObservation }
    | { status: "not-attempted" | "uncertain"; code: string };
/** Only a branded, one-map plan; no transport handle, arbitrary buffer or send callback. */
export async function runPrivatePlan(
    d: HIDDevice,
    plan: PrivatePlan,
    baseline: PrivateObservation,
    guard: Guard,
): Promise<PrivateOutcome> {
    let attempted = false;
    try {
        assertPrivatePlan(plan);
        if (!plan.diff.length) privateError("no-change");
        comparePair(baseline.snapshot, plan.original, "baseline");
        const observed = await reserved(d, guard, (check) =>
            opened(d, check, async () => {
                const both = await pair(d, check, baseline.headers);
                comparePair(both.snapshot, plan.original, "baseline");
                const mode = plan.mode,
                    words = plan.intended[mode];
                // Validate the generated SET independently of the builder. Never accept bytes from a caller.
                const out = buildSetKeymapReport(AIR75, mode, words);
                const prefix = [6, 4, tag[mode], 0, 0x40, 0, 0, 0];
                if (
                    out.byteLength !== 1032 ||
                    !prefix.every((b, i) => out[i] === b)
                )
                    privateError("frame");
                const payload = new DataView(
                    out.buffer,
                    out.byteOffset + 8,
                    1024,
                );
                if (
                    words.length !== 256 ||
                    !words.every((w, i) => w === payload.getUint32(i * 4, true))
                )
                    privateError("frame");
                // The protocol's required prime read stays on the same handle and is never retried.
                const prime = await frame(d, mode, check);
                if (!same(prime.header, baseline.headers[mode]))
                    privateError("frame");
                if (!same(prime.words, plan.original[mode]))
                    privateError("baseline");
                check();
                attempted = true;
                try {
                    await d.sendFeatureReport(
                        6,
                        Uint8Array.from(out.subarray(1)),
                    );
                } finally {
                    await new Promise((resolve) => setTimeout(resolve, 150));
                }
                check();
                const intermediate = await frame(d, mode, check);
                if (!same(intermediate.header, baseline.headers[mode]))
                    privateError("frame");
                if (!same(intermediate.words, words)) privateError("readback");
                const last = await pair(d, check, baseline.headers);
                comparePair(last.snapshot, plan.intended, "readback");
                return last;
            }),
        );
        guard();
        return { status: "matched", code: "matched", observed };
    } catch (err) {
        const allowed = [
            "lock-unavailable",
            "timeout",
            "stale",
            "busy",
            "baseline",
            "frame",
            "readback",
            "device",
            "no-change",
            "plan",
            "origin",
        ];
        return {
            status: attempted ? "uncertain" : "not-attempted",
            code:
                err instanceof Error && allowed.includes(err.message)
                    ? err.message
                    : "io",
        };
    }
}

// Reserve only while performing I/O. Never keep the device open during review.
type Edit = {
    base: StaticState;
    plan: StaticPlan;
    log: import("./privateReceipt.js").ReceiptLog;
    checkBackup: Guard;
};
export type StaticResult =
    | {
          status: "matched";
          state: StaticState;
          verified: number;
          dispatched: number;
      }
    | {
          status: "not-attempted" | "uncertain";
          stage: string;
          verified: number;
          dispatched: number;
      };

async function pinStatic(d: HIDDevice, check: Guard, open: boolean) {
    check();
    const list = (await navigator.hid.getDevices()).filter(
        (x) => x.vendorId === VENDOR_ID && x.productId === PRODUCT_ID,
    );
    check();
    if (
        d.opened !== open ||
        list.filter((x) => x === d).length !== 1 ||
        list.length > 2
    )
        privateError("identity");
    for (const x of list) {
        if (x.productName !== "Air75") privateError("identity");
        for (const k of ["bcdDevice", "versionNumber"] as const)
            if (k in x && Reflect.get(x, k) !== 0x0124) privateError("release");
        const roots = x.collections;
        if (x === d) {
            checkPrivateDevice(d);
            if (
                roots.some(
                    (c) =>
                        c.usagePage === USAGE_PAGE &&
                        c.usage === USAGE &&
                        c.type !== 1,
                )
            )
                privateError("collection");
        } else {
            const keyboard = roots[0];
            const unrelated = (c: HIDCollectionInfo): boolean =>
                (c.featureReports ?? []).every((r) => r.reportId === 0) &&
                (c.children ?? []).every(unrelated);
            if (
                roots.length !== 1 ||
                keyboard?.usagePage !== 1 ||
                keyboard.usage !== 6 ||
                keyboard.type !== 1 ||
                !unrelated(keyboard)
            )
                privateError("ambiguous");
        }
    }
}

export async function runPrivateStatic(
    d: HIDDevice,
    maps: PrivateObservation,
    guard: Guard,
    edit?: Edit,
): Promise<StaticResult> {
    let stage = "identity",
        possible = false,
        verified = 0,
        dispatched = 0;
    const record = (event: string) => {
        if (edit && edit.log.progress(event, dispatched, verified) !== true) {
            stage = "receipt";
            privateError("receipt");
        }
    };
    try {
        const state = await reserved(d, guard, async (check) => {
            if (edit) {
                // Start inside the same origin reservation and six-second budget.
                stage = "receipt-start";
                if (edit.log.start() !== true) privateError("receipt");
                check();
                stage = "backup";
                edit.checkBackup();
                stage = "identity";
            }
            await pinStatic(d, check, false);
            stage = "open";
            const result = await opened(d, check, async () => {
                const active = () => {
                    check();
                    if (!d.opened) privateError("closed");
                };
                const verifyMaps = async () => {
                    // Refuse the first mismatch before requesting another record.
                    for (const mode of modes) {
                        const seen = await frame(d, mode, active);
                        if (
                            !same(seen.header, maps.headers[mode]) ||
                            !same(seen.words, maps.snapshot[mode])
                        ) {
                            record("maps-mismatch");
                            privateError("baseline");
                        }
                    }
                    record("maps-match");
                };
                const query = async (
                    kind: keyof StaticState,
                    expected?: StaticState,
                ) => {
                    const profile = kind === "profile";
                    active();
                    // A selector SET may itself have side effects.
                    possible = true;
                    await d.sendFeatureReport(
                        5,
                        profile
                            ? Uint8Array.of(131, 182, 0, 0, 0)
                            : Uint8Array.of(136, 184, 0, 0, 0),
                    );
                    active();
                    await new Promise((resolve) => setTimeout(resolve, 30));
                    active();
                    const view = await d.receiveFeatureReport(6);
                    active();
                    const data = new Uint8Array(
                        view.buffer,
                        view.byteOffset,
                        view.byteLength,
                    ).slice();
                    if (profile) checkProfile(data);
                    else checkPalette(data);
                    if (expected && !equalBytes(data, expected[kind]))
                        privateError("mismatch");
                    return data;
                };
                await pinStatic(d, active, true);
                stage = "maps-before";
                await verifyMaps();
                stage = "profile-before";
                const profile = await query("profile", edit?.base);
                stage = "palette-before";
                const palette = await query("palette", edit?.base);
                let live = { profile, palette };
                await pinStatic(d, active, true);
                if (!edit) {
                    stage = "close";
                    return live;
                }
                for (const [i, step] of edit.plan.steps.entries()) {
                    stage = "envelope";
                    const { payload, expected } = prepareTransfer(
                        live,
                        edit.base,
                        edit.plan,
                        i,
                    );
                    active();
                    stage = "pre-dispatch";
                    // The durable intent may block. Count the attempt only once
                    // all guards have passed again, immediately before invoking HID.
                    record("armed");
                    check(true);
                    stage =
                        step.kind === "save" ? "palette-set" : "profile-set";
                    dispatched = i + 1;
                    const pending = d.sendFeatureReport(6, payload);
                    try {
                        record("sent");
                    } finally {
                        // Even on receipt failure retain the lock through native settlement.
                        await pending;
                    }
                    active();
                    await new Promise((resolve) => setTimeout(resolve, 300));
                    await pinStatic(d, active, true);
                    const next = { ...live };
                    const order =
                        step.kind === "save"
                            ? (["palette", "profile"] as const)
                            : (["profile", "palette"] as const);
                    for (const kind of order) {
                        stage = kind + "-after";
                        next[kind] = await query(kind, expected);
                    }
                    stage = "maps-after";
                    await verifyMaps();
                    await pinStatic(d, active, true);
                    active();
                    live = next;
                    verified = dispatched;
                    record("verified");
                }
                stage = "close";
                return live;
            });
            if (d.opened) privateError("close");
            check();
            return result;
        });
        guard();
        return { status: "matched", state, verified, dispatched };
    } catch {
        return {
            status: possible ? "uncertain" : "not-attempted",
            stage,
            verified,
            dispatched,
        };
    }
}
