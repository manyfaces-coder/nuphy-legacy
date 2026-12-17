// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it, vi } from "vitest";
import {
    AIR75,
    createSnapshot,
    DATA_REPORT_ID,
    parseKeymapReport,
    serializeKeymapWords,
    serializeSnapshot,
} from "../src/index.js";
import {
    prepareMockWrite,
    simulateVerifiedWrite,
    type MockAir75Port,
} from "../src/mockVerifiedWrite.js";

const unnamed = 255;
const capslock = AIR75.indicesByKeyName.win.capslock!;

async function setup() {
    const win = [...AIR75.defaultKeymap.win];
    const mac = [...AIR75.defaultKeymap.mac];
    win[unnamed] = 0xdeadbeef;
    mac[unnamed] = 0xfedcba98;
    const originalText = await serializeSnapshot(
        await createSnapshot(win, mac),
    );
    const profile = "keys: {capslock: a}\nmackeys: {capslock: b}";
    const plan = await prepareMockWrite(originalText, profile, ["win", "mac"]);
    const maps = { win, mac };
    type Identity = NonNullable<ReturnType<MockAir75Port["identity"]>>;
    let active: Identity | null = {
        model: "Air75 V1",
        eligible: true,
        device: Symbol(),
        generation: Symbol(),
    };
    const confirmation = { ...active, plan };
    const events: string[] = [];
    const outbound: Uint8Array[] = [];
    const response = (mode: "win" | "mac", request: symbol) => {
        const report = new Uint8Array(1032);
        report[0] = DATA_REPORT_ID;
        report.set(serializeKeymapWords(maps[mode]), 8);
        return { ...active!, mode, request, report };
    };
    const read = vi.fn<MockAir75Port["read"]>(async (mode, request) => {
        events.push(`read:${mode}`);
        return response(mode, request);
    });
    const send = vi.fn<MockAir75Port["send"]>(async (mode, report) => {
        events.push(`send:${mode}`);
        outbound.push(report.slice());
        maps[mode] = parseKeymapReport(report);
    });
    const port = { identity: () => active, read, send };
    return {
        plan,
        profile,
        originalText,
        confirmation,
        maps,
        response,
        events,
        outbound,
        port,
        setIdentity: (identity: Identity | null) => {
            active = identity;
        },
        run: () => simulateVerifiedWrite(port, plan, confirmation),
    };
}

describe("Task 06 mock-only verified keymap transaction", () => {
    it("checks the original pair, sends one complete map per selected mode, and reports verification only after exact readback", async () => {
        const f = await setup();
        const result = await f.run();
        expect(result.failure).toBeUndefined();
        expect(result.modes).toEqual({ win: "verified", mac: "verified" });
        expect(f.events).toEqual([
            "read:win",
            "read:mac",
            "read:win",
            "send:win",
            "read:win",
            "read:mac",
            "send:mac",
            "read:mac",
            "read:win",
            "read:mac",
        ]);
        expect(result.finalPairVerified).toBe(true);
        for (const [i, mode] of (["win", "mac"] as const).entries()) {
            const report = f.outbound[i]!;
            expect(report).toHaveLength(1032);
            expect([...report.subarray(0, 8)]).toEqual(
                AIR75.setKeymapHeader[mode],
            );
            expect(f.maps[mode]).toEqual(f.plan.intended[mode]);
            expect(f.maps[mode][unnamed]).toBe(f.plan.original[mode][unnamed]);
        }
        expect(result.originalText).toBe(f.originalText);
        expect(await serializeSnapshot(result.original)).toBe(f.originalText);
        expect(Object.isFrozen(result.original.win)).toBe(true);
    });

    it("leaves unselected modes and unnamed positions alone, and does not send a no-op", async () => {
        const f = await setup();
        const plan = await prepareMockWrite(f.originalText, f.profile, ["mac"]);
        expect(plan.intended.win).toBe(plan.original.win);
        const result = await simulateVerifiedWrite(f.port, plan, {
            ...f.confirmation,
            plan,
        });
        expect(result.modes).toEqual({ win: "untouched", mac: "verified" });
        expect(f.port.send.mock.calls.map(([mode]) => mode)).toEqual(["mac"]);
        expect(f.maps.win).toEqual(plan.original.win);
        const snapshot = await serializeSnapshot(
            await createSnapshot(f.maps.win, f.maps.mac),
        );
        const noop = await prepareMockWrite(snapshot, f.profile, ["mac"]);
        const now = await simulateVerifiedWrite(f.port, noop, {
            ...f.confirmation,
            plan: noop,
        });
        expect(now.modes).toEqual({ win: "untouched", mac: "unchanged" });
        expect(f.port.send).toHaveBeenCalledOnce();
    });

    it("refuses invalid backup, ambiguous YAML, implicit/duplicate targets, mismatched scope, and protected Fn", async () => {
        const { profile, originalText } = await setup();
        await expect(prepareMockWrite("{}", profile, ["win"])).rejects.toThrow(
            /fields/,
        );
        await expect(
            prepareMockWrite(originalText, "keys: {lbracket: esc}", ["win"]),
        ).rejects.toThrow(/bracket/);
        await expect(
            prepareMockWrite(originalText, profile, []),
        ).rejects.toThrow(/distinct/);
        await expect(
            prepareMockWrite(originalText, profile, ["win", "win"]),
        ).rejects.toThrow(/distinct/);
        await expect(
            prepareMockWrite(originalText, profile, ["win"], {
                strategy: "replace-both",
            }),
        ).rejects.toThrow(/must match/);
        await expect(
            prepareMockWrite(originalText, "keys: {fn: esc}", ["win"]),
        ).rejects.toThrow(/protected Fn/);
    });

    it("uses the explicit replacement preview and never infers a missing mode", async () => {
        const f = await setup();
        f.maps.mac[capslock] = AIR75.keycodesByKeyName.a!;
        const text = await serializeSnapshot(
            await createSnapshot(f.maps.win, f.maps.mac),
        );
        await expect(
            prepareMockWrite(text, "keys: {}", ["mac"], {
                strategy: "replace-mac",
            }),
        ).rejects.toThrow(/mackeys/);
        const plan = await prepareMockWrite(text, "mackeys: {}", ["mac"], {
            strategy: "replace-mac",
        });
        expect(plan.intended.mac[capslock]).toBe(
            AIR75.defaultKeymap.mac[capslock],
        );
        expect(plan.intended.mac[unnamed]).toBe(f.maps.mac[unnamed]);
        expect(Object.isFrozen(plan.intended.mac)).toBe(true);
    });

    it("requires exact plan confirmation and a currently eligible unique mock session", async () => {
        const f = await setup();
        await expect(
            simulateVerifiedWrite(f.port, f.plan, {
                ...f.confirmation,
                plan: { ...f.plan },
            }),
        ).rejects.toThrow(/Confirm/);
        const rejected = await simulateVerifiedWrite(f.port, f.plan, {
            ...f.confirmation,
            generation: Symbol(),
        });
        expect(rejected).toMatchObject({
            modes: { win: "untouched", mac: "untouched" },
            failure: { stage: "preflight", reason: "ineligible-session" },
        });
        f.setIdentity({ ...f.confirmation, eligible: false });
        const ambiguous = await f.run();
        expect(ambiguous.failure?.reason).toBe("ineligible-session");
        expect(f.port.read).not.toHaveBeenCalled();
        expect(f.port.send).not.toHaveBeenCalled();
    });

    it("stops before sending if the original drifts at an unnamed slot in either mode", async () => {
        const f = await setup();
        f.maps.mac[unnamed] = 0;
        const result = await f.run();
        expect(result.failure).toEqual({
            mode: "mac",
            stage: "preflight",
            reason: "baseline-mismatch",
            slot: unnamed,
        });
        expect(result.modes).toEqual({ win: "untouched", mac: "untouched" });
        expect(f.port.send).not.toHaveBeenCalled();
    });

    it.each(["wrong mode", "old request", "old generation", "other device"])(
        "rejects %s provenance at readback even when all words match",
        async (fault) => {
            const f = await setup();
            const normal = f.port.read.getMockImplementation()!;
            const old = Symbol();
            f.port.read
                .mockImplementationOnce(normal)
                .mockImplementationOnce(normal)
                .mockImplementationOnce(normal)
                .mockImplementationOnce(async (mode, request) => {
                    const reply = f.response(mode, request);
                    if (fault === "wrong mode")
                        return { ...reply, mode: "mac" };
                    if (fault === "old request")
                        return { ...reply, request: old };
                    if (fault === "old generation")
                        return { ...reply, generation: old };
                    return { ...reply, device: old };
                });
            const result = await f.run();
            expect(f.maps.win).toEqual(f.plan.intended.win);
            expect(result.failure).toEqual({
                mode: "win",
                stage: "readback",
                reason: "wrong-provenance",
            });
            expect(result.modes).toEqual({
                win: "uncertain",
                mac: "untouched",
            });
            expect(f.port.send).toHaveBeenCalledOnce();
        },
    );

    it.each(["bad size", "bad ID", "read rejection"])(
        "stops without a send on %s during preflight",
        async (fault) => {
            const f = await setup();
            f.port.read.mockImplementationOnce(async (mode, request) => {
                const reply = f.response(mode, request);
                if (fault === "read rejection")
                    throw new Error("fake read failure");
                if (fault === "bad size")
                    return { ...reply, report: reply.report.subarray(0, 100) };
                reply.report[0] = 0;
                return reply;
            });
            const result = await f.run();
            expect(result.failure).toEqual({
                mode: "win",
                stage: "preflight",
                reason:
                    fault === "read rejection"
                        ? "read-failed"
                        : "invalid-report",
            });
            expect(f.port.read).toHaveBeenCalledOnce();
            expect(f.port.send).not.toHaveBeenCalled();
        },
    );

    it("catches a dropped send and stops before touching the other mode", async () => {
        const f = await setup();
        f.port.send.mockResolvedValueOnce(undefined);
        const result = await f.run();
        expect(result.failure).toEqual({
            mode: "win",
            stage: "readback",
            reason: "readback-mismatch",
            slot: capslock,
        });
        expect(result.modes).toEqual({ win: "uncertain", mac: "untouched" });
        expect(f.port.send).toHaveBeenCalledOnce();
    });

    it("does not accept a mutated send buffer as expected readback, including unnamed data", async () => {
        const f = await setup();
        f.port.send.mockImplementationOnce(async (mode, report) => {
            report[8 + 4 * unnamed] = 0;
            f.maps[mode] = parseKeymapReport(report);
        });
        const result = await f.run();
        expect(result.failure).toEqual({
            mode: "win",
            stage: "readback",
            reason: "readback-mismatch",
            slot: unnamed,
        });
        expect(f.plan.intended.win[unnamed]).toBe(0xdeadbeef);
        expect(result.modes).toEqual({ win: "uncertain", mac: "untouched" });
        expect(f.port.send).toHaveBeenCalledOnce();
    });

    it.each(["win", "mac"] as const)(
        "treats rejected %s send as uncertain even if it changed all words",
        async (mode) => {
            const f = await setup();
            const normal = f.port.send.getMockImplementation()!;
            if (mode === "mac") f.port.send.mockImplementationOnce(normal);
            f.port.send.mockImplementationOnce(async (target, report) => {
                await normal(target, report);
                throw new Error("fake post-send failure");
            });
            const result = await f.run();
            expect(f.maps[mode]).toEqual(f.plan.intended[mode]);
            expect(result.modes).toEqual(
                mode === "win"
                    ? { win: "uncertain", mac: "untouched" }
                    : { win: "verified", mac: "uncertain" },
            );
            expect(result.failure).toEqual({
                mode,
                stage: "send",
                reason: "send-failed",
            });
            expect(f.port.send).toHaveBeenCalledTimes(mode === "win" ? 1 : 2);
            expect(result.originalText).toBe(f.originalText);
        },
    );

    it("rechecks a mode just before its send; a later baseline drift stops the second send", async () => {
        const f = await setup();
        const normal = f.port.send.getMockImplementation()!;
        f.port.send.mockImplementationOnce(async (mode, report) => {
            await normal(mode, report);
            f.maps.mac[unnamed] = 42;
        });
        const result = await f.run();
        expect(result.modes).toEqual({ win: "verified", mac: "untouched" });
        expect(result.failure).toEqual({
            mode: "mac",
            stage: "preflight",
            reason: "baseline-mismatch",
            slot: unnamed,
        });
        expect(f.port.send).toHaveBeenCalledOnce();
    });

    it("treats disconnect following a send as uncertain; no reads or retries after disconnect", async () => {
        const f = await setup();
        f.port.send.mockImplementationOnce(async () => f.setIdentity(null));
        const result = await f.run();
        expect(result.failure).toEqual({
            mode: "win",
            stage: "readback",
            reason: "ineligible-session",
        });
        expect(result.modes).toEqual({ win: "uncertain", mac: "untouched" });
        expect(f.port.read).toHaveBeenCalledTimes(3);
        expect(f.port.send).toHaveBeenCalledOnce();
    });

    it("blocks overlapping handles for the same device while stale pending I/O settles", async () => {
        const f = await setup();
        let resolveRead!: () => void;
        f.port.read.mockImplementationOnce(
            (mode, request) =>
                new Promise((resolve) => {
                    const reply = f.response(mode, request);
                    resolveRead = () => resolve(reply);
                }),
        );
        const first = f.run();
        const generation = Symbol();
        f.setIdentity({ ...f.confirmation, generation });
        const current = { ...f.confirmation, generation };
        const otherHandle = { ...f.port };
        const blocked = await simulateVerifiedWrite(
            otherHandle,
            f.plan,
            current,
        );
        expect(blocked.failure?.reason).toBe("overlap");
        expect(f.port.read).toHaveBeenCalledOnce();
        resolveRead();
        const stale = await first;
        expect(stale.failure?.reason).toBe("ineligible-session");
        expect(f.port.send).not.toHaveBeenCalled();
        const result = await simulateVerifiedWrite(
            otherHandle,
            f.plan,
            current,
        );
        expect(result.modes).toEqual({ win: "verified", mac: "verified" });
    });
});

it("does not report a second selected mode as unchanged if it drifts after preflight", async () => {
    const f = await setup();
    const plan = await prepareMockWrite(f.originalText, "keys: {capslock: a}", [
        "win",
        "mac",
    ]);
    const normal = f.port.send.getMockImplementation()!;
    f.port.send.mockImplementationOnce(async (mode, report) => {
        await normal(mode, report);
        f.maps.mac[unnamed] = 0;
    });
    const result = await simulateVerifiedWrite(f.port, plan, {
        ...f.confirmation,
        plan,
    });
    expect(result.modes).toEqual({ win: "verified", mac: "untouched" });
    expect(result.failure).toEqual({
        mode: "mac",
        stage: "preflight",
        reason: "baseline-mismatch",
        slot: unnamed,
    });
    expect(f.port.send).toHaveBeenCalledOnce();
});

it("stops on a malformed post-send read, preserving the original for recovery", async () => {
    const f = await setup();
    const normal = f.port.read.getMockImplementation()!;
    f.port.read
        .mockImplementationOnce(normal)
        .mockImplementationOnce(normal)
        .mockImplementationOnce(normal);
    f.port.read.mockImplementationOnce(async (mode, request) => ({
        ...f.response(mode, request),
        report: new Uint8Array(32),
    }));
    const result = await f.run();
    expect(result.failure).toEqual({
        mode: "win",
        stage: "readback",
        reason: "invalid-report",
    });
    expect(result.modes).toEqual({ win: "uncertain", mac: "untouched" });
    expect(result.originalText).toBe(f.originalText);
    expect(f.port.send).toHaveBeenCalledOnce();
});

it.each([false, true])(
    "detects cross-mode corruption in the final audit (both selected: %s)",
    async (both) => {
        const f = await setup();
        const plan = both
            ? f.plan
            : await prepareMockWrite(f.originalText, f.profile, ["mac"]);
        const normal = f.port.send.getMockImplementation()!;
        if (both) f.port.send.mockImplementationOnce(normal);
        f.port.send.mockImplementationOnce(async (mode, report) => {
            await normal(mode, report);
            f.maps.win[unnamed] = 0;
        });
        const result = await simulateVerifiedWrite(f.port, plan, {
            ...f.confirmation,
            plan,
        });
        expect(result.finalPairVerified).toBe(false);
        expect(result.modes).toEqual({
            win: both ? "verified" : "untouched",
            mac: "verified",
        });
        expect(result.failure).toEqual({
            mode: "win",
            stage: "final-audit",
            reason: "readback-mismatch",
            slot: unnamed,
        });
        expect(result.original.win[unnamed]).toBe(0xdeadbeef);
        expect(f.port.send).toHaveBeenCalledTimes(both ? 2 : 1);
    },
);
