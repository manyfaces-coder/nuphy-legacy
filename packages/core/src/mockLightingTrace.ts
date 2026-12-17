// SPDX-License-Identifier: GPL-3.0-or-later
// Internal diagnostic for fake-timer tests only. It accepts no device,
// transport, packet or user-provided lighting configuration.
import { AIR75 } from "./descriptors.js";
import { NuPhyKeyboard } from "./device.js";
import { LightingEffect } from "./lighting.js";

type Stage =
    | "open"
    | "handshake-1"
    | "handshake-2"
    | "frame"
    | "config"
    | "close"
    | "unexpected-io";
type FailureKind = "injected-failure" | "unexpected-io";

interface TraceEvent {
    readonly stage: Stage;
    readonly elapsedMs: number;
    readonly outcome: "ok" | "failed";
    readonly reportId?: number;
    /** Includes the report ID, as in the internal transport contract. */
    readonly reportLength?: number;
    readonly errorKind?: FailureKind;
}

type Fault = Exclude<Stage, "unexpected-io"> | "frame-and-close";

const fixture = Object.freeze({
    r: 0x11,
    g: 0x22,
    b: 0x33,
    effect: LightingEffect.solid,
});

/**
 * Drives the existing legacy sequence with only a local fake transport.
 * Use a scoped fake performance clock and timeout scheduler in tests.
 * A completed simulation does not establish any lighting effect.
 */
export async function simulateLightingTrace(fault?: Fault) {
    const started = performance.now();
    const trace: TraceEvent[] = [];
    let requestCount = 0;
    let dataCount = 0;

    function stage(name: Stage, report?: Uint8Array) {
        const errorKind =
            name === "unexpected-io"
                ? "unexpected-io"
                : fault === name ||
                    (fault === "frame-and-close" &&
                        (name === "frame" || name === "close"))
                  ? "injected-failure"
                  : undefined;
        trace.push(
            Object.freeze({
                stage: name,
                elapsedMs: Math.max(0, Math.round(performance.now() - started)),
                outcome: errorKind ? "failed" : "ok",
                ...(report
                    ? { reportId: report[0], reportLength: report.byteLength }
                    : {}),
                ...(errorKind ? { errorKind } : {}),
            }),
        );
        if (errorKind) throw new Error("Synthetic diagnostic fault.");
    }

    const keyboard = new NuPhyKeyboard(AIR75, {
        productString: AIR75.productString,
        async open() {
            stage("open");
            return {
                async sendRequestReport(report) {
                    stage(
                        (["handshake-1", "handshake-2"] as const)[
                            requestCount++
                        ] ?? "unexpected-io",
                        report,
                    );
                },
                async sendDataReport(report) {
                    stage(
                        (["frame", "config"] as const)[dataCount++] ??
                            "unexpected-io",
                        report,
                    );
                },
                async receiveDataReport(): Promise<Uint8Array> {
                    stage("unexpected-io");
                    throw new Error("Unexpected mock read.");
                },
                async close() {
                    stage("close");
                },
            };
        },
    });

    let outcome: "simulation-completed" | "simulation-failed";
    try {
        await keyboard.setLighting(fixture);
        outcome = "simulation-completed";
    } catch {
        // Legacy cleanup may replace an earlier exception. Retain the stage
        // history and classify the primary fault without exporting exceptions.
        outcome = "simulation-failed";
    }
    return Object.freeze({
        format: "air75-mock-rgb-trace-v1",
        outcome,
        effect: "unverified",
        firstFailure: trace.find((event) => event.outcome === "failed")?.stage,
        stages: Object.freeze(trace),
    });
}
