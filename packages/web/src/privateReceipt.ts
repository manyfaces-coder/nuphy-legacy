// SPDX-License-Identifier: GPL-3.0-or-later
// 14F14D · 2026-12-23. Historical evidence only. Never a source of device state.
import type { StaticPlan } from "@nuphy-legacy/core/private-static";
export const receiptKey = "nuphy-legacy.rgb-receipt.v1";
type Outcome = "incomplete" | "matched" | "uncertain" | "not-attempted";
type Receipt = {
    version: 1;
    attempt?: string;
    timestamp: string;
    requested: string;
    planned: number;
    dispatched: number;
    verified: number;
    verifiedChanges: StaticPlan["steps"];
    layouts: ("matched" | "mismatch" | "unconfirmed")[];
    closure: "closed" | "unconfirmed" | "not-opened";
    outcome: Outcome;
    stage: string;
    interrupted: boolean;
};
let fallback: Receipt | undefined;
// Synchronous corruption check for page termination. No authenticity guarantee.
function encode(r: Receipt) {
    const body = JSON.stringify(r);
    let hash = 2166136261;
    for (let i = 0; i < body.length; i++)
        hash = Math.imul(hash ^ body.charCodeAt(i), 16777619);
    return JSON.stringify({ hash, body });
}
function decode(raw: string): Receipt {
    if (raw.length > 4096) throw Error();
    const r: Receipt = JSON.parse(JSON.parse(raw).body);
    const {
        planned: n,
        dispatched: d,
        verified: v,
        verifiedChanges: steps,
        layouts,
    } = r;
    const kinds = steps.map((s) => s.kind).join(",");
    if (
        encode(r) !== raw ||
        r.version !== 1 ||
        (r.attempt !== undefined && !/^[a-f0-9-]{36}$/.test(r.attempt)) ||
        new Date(r.timestamp).toISOString() !== r.timestamp ||
        !/^#[0-9A-F]{6}$/.test(r.requested) ||
        ![1, 2, 3].includes(n) ||
        ![d, v].every(Number.isInteger) ||
        v < 0 ||
        v > d ||
        d > n ||
        d - v > 1 ||
        steps.length !== v ||
        !Array.isArray(layouts) ||
        layouts.length !== d + 1 ||
        !layouts.every(
            (x, i) =>
                ["matched", "mismatch", "unconfirmed"].includes(x) &&
                (i > v ||
                    (!i && !d && r.outcome !== "matched") ||
                    x === "matched"),
        ) ||
        !["closed", "unconfirmed", "not-opened"].includes(r.closure) ||
        !["incomplete", "matched", "uncertain", "not-attempted"].includes(
            r.outcome,
        ) ||
        typeof r.interrupted !== "boolean" ||
        typeof r.stage !== "string" ||
        !/^[a-z-]{1,32}$/.test(r.stage) ||
        (r.outcome === "matched" &&
            (v !== n ||
                r.closure !== "closed" ||
                r.stage !== "close" ||
                r.interrupted)) ||
        (r.outcome === "not-attempted" && d !== 0) ||
        !(
            n === 1
                ? ["red", "select"]
                : n === 2
                  ? ["save,select"]
                  : ["red,save,select"]
        ).some((path) => path.split(",").slice(0, v).join(",") === kinds) ||
        !steps.every((s) =>
            s.kind === "save"
                ? typeof s.diff === "string" &&
                  /^\[20[012]\] [0-9A-F]{2} → [0-9A-F]{2}( · \[20[012]\] [0-9A-F]{2} → [0-9A-F]{2}){0,2}$/.test(
                      s.diff,
                  )
                : s.diff ===
                  (s.kind === "red" ? "[54] 01 → 00" : "[54] 00 → 01"),
        )
    )
        throw Error();
    return r;
}
// A late write from a faulty storage shim can touch only its own slot.
// Retiring the marker makes an abandoned slot invisible after restart.
export const receiptSlot = (key: string) =>
    key.startsWith(receiptKey + ".data.");
const markerPrefix = receiptKey + ".active.";
// A terminal record contains device evidence. Only a subsequent marker
// transition proves the writer read that record back before reporting success.
const acknowledged = "acknowledged";
function receiptKeys() {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = synchronous(localStorage.key(i));
        if (
            key &&
            (key === receiptKey ||
                key.startsWith(markerPrefix) ||
                receiptSlot(key))
        )
            keys.push(key);
    }
    return keys;
}
const read = (key: string) => synchronous(localStorage.getItem(key));
export function lastReceipt() {
    if (fallback) return { receipt: fallback, error: "unsaved" };
    try {
        const markers = receiptKeys().filter((k) => k.startsWith(markerPrefix));
        const slots = markers
            .map((k) => k.slice(markerPrefix.length))
            .filter((id) => read(receiptKey + ".data." + id) !== null);
        if (slots.length > 1) return { error: "invalid" };
        const id = slots[0];
        const raw = read(id ? receiptKey + ".data." + id : receiptKey);
        if (raw === null)
            return { error: markers.length ? "invalid" : "missing" };
        try {
            const receipt = decode(raw);
            if (id) {
                const marker = read(markerPrefix + id);
                if (receipt.attempt !== id) throw Error();
                if (receipt.outcome === "matched" && marker === "1") {
                    receipt.outcome = "uncertain";
                    receipt.stage = "receipt";
                } else if (
                    marker !==
                    (receipt.outcome === "matched" ? acknowledged : "1")
                ) {
                    throw Error();
                }
            }
            return { receipt };
        } catch {
            return { error: "invalid" };
        }
    } catch {
        return { error: "unavailable" };
    }
}
export function beginReceipt(plan: StaticPlan) {
    const r: Receipt = {
        version: 1,
        attempt: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        requested: plan.draft,
        planned: plan.steps.length,
        dispatched: 0,
        verified: 0,
        verifiedChanges: [],
        layouts: ["unconfirmed"],
        closure: "unconfirmed",
        outcome: "incomplete",
        stage: "start",
        interrupted: false,
    };
    const key = receiptKey + ".data." + r.attempt,
        marker = markerPrefix + r.attempt;
    // LocalStorage is synchronous. A promise is never a commit, even if it
    // resolves later. Do not attach any continuation that could resume work.
    let done = false,
        failed = false,
        previous: string | null = null;
    function save(): boolean {
        if (done || failed) return false;
        try {
            const raw = encode(r);
            if (read(marker) !== "1" || read(key) !== previous) throw Error();
            synchronous(localStorage.setItem(key, raw));
            if (read(key) !== raw || read(marker) !== "1") throw Error();
            // Synchronous publication is the commit point. Never publish on
            // failed readback, even if marker cleanup also becomes impossible.
            if (r.outcome === "matched")
                synchronous(localStorage.setItem(marker, acknowledged));
            previous = raw;
            fallback = undefined;
            return true;
        } catch {
            failed = true;
            fallback = r;
            return false;
        }
    }
    return {
        start() {
            if (done || failed || previous !== null) return false;
            // Invalidate any prior success before admitting the operation.
            try {
                for (const old of receiptKeys()) {
                    synchronous(localStorage.removeItem(old));
                    if (read(old) !== null) throw Error();
                }
                synchronous(localStorage.setItem(marker, "1"));
            } catch {
                failed = true;
                fallback = r;
                return false;
            }
            return save();
        },
        progress(stage: string, dispatched: number, verified: number) {
            if (done || failed || previous === null || r.interrupted)
                return false;
            r.stage = stage;
            r.dispatched = dispatched;
            r.verified = verified;
            r.verifiedChanges = plan.steps.slice(0, verified);
            if (stage === "sent") r.layouts.push("unconfirmed");
            if (stage === "maps-match") r.layouts[dispatched] = "matched";
            if (stage === "maps-mismatch") r.layouts[dispatched] = "mismatch";
            return save() && !r.interrupted;
        },
        interrupt() {
            if (!done) r.interrupted = true;
        },
        finish(
            outcome: Outcome,
            stage: string,
            dispatched = r.dispatched,
            verified = r.verified,
        ) {
            if (done) return false;
            const requested = outcome;
            r.stage = stage;
            // Include a synchronous throw from sendFeatureReport, or an
            // interruption before its post-invocation checkpoint.
            r.dispatched = dispatched;
            r.verified = verified;
            r.verifiedChanges = plan.steps.slice(0, verified);
            if (r.layouts.length === dispatched) r.layouts.push("unconfirmed");
            if (
                outcome === "matched" &&
                (r.interrupted ||
                    failed ||
                    r.verified !== r.planned ||
                    r.layouts.some((x) => x !== "matched"))
            )
                outcome = "uncertain";
            r.outcome = outcome;
            if (outcome === "matched") r.closure = "closed";
            else if (
                ["backup", "identity", "stale", "receipt-start"].includes(stage)
            )
                r.closure = "not-opened";
            const saved = previous !== null && save();
            done = true;
            if (!saved) {
                if (r.outcome === "matched") {
                    r.outcome = "uncertain";
                    r.stage = "receipt";
                    // A terminal write with failed readback cannot certify success.
                    try {
                        synchronous(localStorage.removeItem(marker));
                    } catch {
                        /* inaccessible storage */
                    }
                }
                if (!failed) fallback = r;
            }
            return saved && r.outcome === requested;
        },
    };
}
function synchronous<T>(value: T): T {
    if (
        value &&
        typeof (value as unknown as PromiseLike<unknown>).then === "function"
    ) {
        void Promise.resolve(value).catch(() => {});
        throw Error("asynchronous storage");
    }
    return value;
}
export type ReceiptLog = ReturnType<typeof beginReceipt>;
