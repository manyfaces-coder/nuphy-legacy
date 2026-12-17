// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { simulateLightingTrace } from "../src/mockLightingTrace.js";

type Fault = Parameters<typeof simulateLightingTrace>[0];

async function run(fault?: Fault) {
    const pending = simulateLightingTrace(fault);
    await vi.runAllTimersAsync();
    return pending;
}

describe("offline RGB diagnostic on a synthetic transport", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["setTimeout", "performance"] });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("traces the legacy sequence and simulated waits without reading or verifying the effect", async () => {
        const report = await run();
        expect(report).toEqual({
            format: "air75-mock-rgb-trace-v1",
            outcome: "simulation-completed",
            effect: "unverified",
            firstFailure: undefined,
            stages: [
                { stage: "open", elapsedMs: 0, outcome: "ok" },
                {
                    stage: "handshake-1",
                    elapsedMs: 0,
                    outcome: "ok",
                    reportId: 5,
                    reportLength: 6,
                },
                {
                    stage: "handshake-2",
                    elapsedMs: 30,
                    outcome: "ok",
                    reportId: 5,
                    reportLength: 6,
                },
                {
                    stage: "frame",
                    elapsedMs: 60,
                    outcome: "ok",
                    reportId: 6,
                    reportLength: 1032,
                },
                {
                    stage: "config",
                    elapsedMs: 90,
                    outcome: "ok",
                    reportId: 6,
                    reportLength: 1032,
                },
                { stage: "close", elapsedMs: 240, outcome: "ok" },
            ],
        });
    });

    it.each([
        ["open", ["open"]],
        ["handshake-1", ["open", "handshake-1", "close"]],
        ["handshake-2", ["open", "handshake-1", "handshake-2", "close"]],
        ["frame", ["open", "handshake-1", "handshake-2", "frame", "close"]],
        [
            "config",
            ["open", "handshake-1", "handshake-2", "frame", "config", "close"],
        ],
        [
            "close",
            ["open", "handshake-1", "handshake-2", "frame", "config", "close"],
        ],
    ] as const)(
        "stops on a %s fault, closing an opened channel once and never retrying",
        async (fault, expected) => {
            const report = await run(fault);
            expect(report.outcome).toBe("simulation-failed");
            expect(report.effect).toBe("unverified");
            expect(report.firstFailure).toBe(fault);
            expect(report.stages.map(({ stage }) => stage)).toEqual(expected);
            expect(
                report.stages.filter(({ outcome }) => outcome === "failed"),
            ).toMatchObject([{ stage: fault, errorKind: "injected-failure" }]);
            expect(JSON.stringify(report)).not.toContain(
                "Synthetic diagnostic fault.",
            );
            expect(vi.getTimerCount()).toBe(0);
        },
    );

    it("retains both the primary send error and the secondary cleanup error", async () => {
        const report = await run("frame-and-close");
        expect(report.outcome).toBe("simulation-failed");
        expect(report.firstFailure).toBe("frame");
        expect(report.stages.map(({ stage }) => stage)).toEqual([
            "open",
            "handshake-1",
            "handshake-2",
            "frame",
            "close",
        ]);
        expect(
            report.stages.filter(({ outcome }) => outcome === "failed"),
        ).toEqual([
            {
                stage: "frame",
                elapsedMs: 60,
                outcome: "failed",
                reportId: 6,
                reportLength: 1032,
                errorKind: "injected-failure",
            },
            {
                stage: "close",
                elapsedMs: 60,
                outcome: "failed",
                errorKind: "injected-failure",
            },
        ]);
    });

    it("starts an independent trace for each explicit consecutive call", async () => {
        const before = await run();
        const fault = await run("handshake-1");
        const after = await run();
        expect(before).toEqual(after);
        expect(before.stages).not.toBe(after.stages);
        expect(
            fault.stages.map(({ stage, elapsedMs }) => [stage, elapsedMs]),
        ).toEqual([
            ["open", 0],
            ["handshake-1", 0],
            ["close", 0],
        ]);
        expect(fault.firstFailure).toBe("handshake-1");
        expect(vi.getTimerCount()).toBe(0);
    });
});
