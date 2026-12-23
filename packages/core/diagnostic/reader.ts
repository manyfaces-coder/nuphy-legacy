// SPDX-License-Identifier: GPL-3.0-or-later
import {
    controls,
    envelope,
    InvalidRecord,
    requireValid,
    type Controls,
    type Envelope,
    type Intent,
    type Observation,
} from "./records.js";

export type Session = {
    device: symbol;
    generation: symbol;
    candidates: number;
    connected: boolean;
    reservation: symbol | null;
    invalidated: AbortSignal;
    context: Controls;
};
export type Request = {
    readonly intent: Intent;
    readonly token: symbol;
    readonly signal: AbortSignal;
};
export type Reply = {
    token: symbol;
    device: symbol;
    generation: symbol;
    result: Envelope;
};
export interface SyntheticTransport {
    readonly source: "synthetic";
    session(): Session;
    read(request: Request): Promise<Reply>;
}

function snapshot(io: SyntheticTransport) {
    const s = io.session();
    requireValid(io.source === "synthetic" && s.candidates === 1, "ambiguous");
    requireValid(s.connected === true, "disconnected");
    requireValid(
        typeof s.device === "symbol" && typeof s.generation === "symbol",
        "identity",
    );
    requireValid(typeof s.reservation === "symbol", "reservation-lost");
    requireValid(
        s.invalidated instanceof AbortSignal && !s.invalidated.aborted,
        "invalidated",
    );
    return { ...s, context: controls(s.context) };
}

// One in-process slot, even across distinct wrappers. As in privateHid.reserved,
// only settlement of actual work releases it. A deadline only ends the caller's wait.
let occupied = false;
export async function observe(
    io: SyntheticTransport,
    signal: AbortSignal,
    timeoutMs = 1500,
): Promise<Observation> {
    requireValid(!occupied, "busy");
    requireValid(
        Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 10000,
        "invalid-timeout",
    );
    requireValid(signal instanceof AbortSignal && !signal.aborted, "cancelled");
    occupied = true;
    const stop = new AbortController();
    const end = performance.now() + timeoutMs;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let invalidated: AbortSignal | undefined;
    const cancel = () => stop.abort("cancelled");
    const invalidate = () => stop.abort("invalidated");
    const work = async (): Promise<Observation> => {
        try {
            const initial = snapshot(io);
            invalidated = initial.invalidated;
            invalidated.addEventListener("abort", invalidate, { once: true });
            function guard() {
                if (performance.now() >= end) stop.abort("timeout");
                if (stop.signal.aborted)
                    throw new InvalidRecord(stop.signal.reason);
                const now = snapshot(io);
                requireValid(
                    now.device === initial.device &&
                        now.generation === initial.generation &&
                        now.invalidated === initial.invalidated &&
                        now.reservation === initial.reservation &&
                        JSON.stringify(now.context) ===
                            JSON.stringify(initial.context),
                    "context-changed",
                );
            }
            async function read(intent: Intent) {
                guard();
                const token = Symbol();
                const reply = await io.read(
                    Object.freeze({ intent, token, signal: stop.signal }),
                );
                guard();
                requireValid(
                    reply?.token === token &&
                        reply.device === initial.device &&
                        reply.generation === initial.generation,
                    "stale-completion",
                );
                const result = envelope(reply.result, intent);
                requireValid(
                    result.correlation === "supported" &&
                        result.freshness === "supported" &&
                        result.lengthBasis === "returned-count",
                    "ambiguous-reply",
                );
                return result;
            }
            const profile = await read("profile");
            const palette = await read("palette");
            guard();
            return {
                source: "synthetic",
                context: initial.context,
                profile,
                palette,
            };
        } finally {
            occupied = false;
        }
    };
    signal.addEventListener("abort", cancel, { once: true });
    const stopped = new Promise<never>((_, reject) => {
        stop.signal.addEventListener(
            "abort",
            () => reject(new InvalidRecord(stop.signal.reason)),
            { once: true },
        );
        timer = setTimeout(() => stop.abort("timeout"), timeoutMs);
    });
    try {
        return await Promise.race([work(), stopped]);
    } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        invalidated?.removeEventListener("abort", invalidate);
    }
}
