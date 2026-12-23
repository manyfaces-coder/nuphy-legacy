// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it, vi } from "vitest";
import {
    rehearseOemRgbReads,
    type MockEvent,
    type MockSession,
} from "./fixtures/mockOemRgbRead.js";

function fixture(profileLength = 262) {
    const origin: MockSession = {
        device: Symbol("private synthetic device"),
        session: Symbol("private synthetic session"),
        switchLabel: "win",
    };
    const packet = (size: number, command: number) => {
        const bytes = Uint8Array.from(
            { length: size },
            (_, i) => (i * 23 + 109) & 0xff,
        );
        bytes.set([6, command, 0x99]); // byte 2 is deliberately not interpreted
        return bytes;
    };
    const profile = {
        type: "reply",
        intent: "profile",
        framing: "id-inclusive",
        origin,
        clipped: false,
        bytes: packet(profileLength, 0x83),
    } as const;
    const frame = {
        ...profile,
        intent: "palette-frame",
        bytes: packet(1032, 0x88),
    } as const;
    return { origin, profile, frame };
}

describe("OEM RGB read rehearsal (no physical transport)", () => {
    it.each([262, 263, 1032])(
        "preserves the complete synthetic profile envelope of %i bytes without normalizing padding",
        (profileLength) => {
            const { origin, profile, frame } = fixture(profileLength);
            const before = [profile.bytes.slice(), frame.bytes.slice()];
            expect(rehearseOemRgbReads([profile, frame], origin)).toEqual({
                format: "air75-oem-rgb-read-mock-v1",
                source: "synthetic-id-inclusive-envelope",
                wireLength: "unverified",
                identity: "unverified",
                freshness: "unverified",
                restore: "blocked",
                attempts: ["profile", "palette-frame"],
                replies: [
                    { intent: "profile", observedBytes: profileLength },
                    { intent: "palette-frame", observedBytes: 1032 },
                ],
                outcome: "completed",
                archive: "exact-synthetic-roundtrip",
            });
            expect([profile.bytes, frame.bytes]).toEqual(before);
        },
    );

    it("does not open, enumerate, send feature reports or write settings", () => {
        const { origin, profile, frame } = fixture();
        const access = vi.fn(() => {
            throw new Error("Unexpected HID access");
        });
        vi.stubGlobal("navigator", {
            get hid() {
                return access();
            },
        });
        try {
            const report = rehearseOemRgbReads([profile, frame], origin);
            expect(report.attempts).toEqual(["profile", "palette-frame"]);
            expect(access).not.toHaveBeenCalled();
            expect(JSON.stringify(report)).not.toMatch(
                /serial|bytes":\[|private|offset|deviceId/,
            );
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it("stops before attempting the frame when profile has the wrong command", () => {
        const { origin, profile } = fixture();
        profile.bytes[1] = 0x88;
        const unreadFrame = vi.fn(() => {
            throw new Error("Frame must not be attempted");
        });
        const queue: MockEvent[] = [profile];
        Object.defineProperty(queue, 1, { get: unreadFrame });
        expect(rehearseOemRgbReads(queue, origin)).toMatchObject({
            outcome: "stopped",
            failedIntent: "profile",
            failure: "wrong-command",
            replies: [],
            attempts: ["profile"],
            archive: "discarded",
        });
        expect(unreadFrame).not.toHaveBeenCalled();
    });

    it("rejects swapped intents and won't use the same reply twice", () => {
        const { origin, profile, frame } = fixture();
        expect(rehearseOemRgbReads([frame, profile], origin)).toMatchObject({
            failure: "wrong-intent",
            attempts: ["profile"],
            replies: [],
        });
        expect(rehearseOemRgbReads([profile, profile], origin)).toMatchObject({
            failure: "wrong-intent",
            failedIntent: "palette-frame",
            replies: [{ intent: "profile", observedBytes: 262 }],
            archive: "discarded",
        });
    });

    it.each([
        ["truncated profile", "profile", "length-outside-model"],
        ["truncated frame", "palette-frame", "length-outside-model"],
        [
            "larger than supplied buffer",
            "palette-frame",
            "length-outside-model",
        ],
        ["HID ID mismatch", "palette-frame", "wrong-report-id"],
        ["response class mismatch", "palette-frame", "wrong-command"],
        ["missing explicit framing", "palette-frame", "unknown-framing"],
        [
            "known truncation despite full visible size",
            "palette-frame",
            "clipped",
        ],
    ] as const)(
        "stops on %s and discards the unfinished archive",
        (fault, failedIntent, failure) => {
            const { origin, profile, frame } = fixture();
            const short = (r: typeof profile | typeof frame) =>
                r.bytes.slice(0, -1);
            let events: MockEvent[] = [profile, frame];
            if (fault === "truncated profile")
                events[0] = { ...profile, bytes: short(profile) };
            else if (fault === "truncated frame")
                events[1] = { ...frame, bytes: short(frame) };
            else if (fault === "larger than supplied buffer")
                events[1] = {
                    ...frame,
                    bytes: Uint8Array.from([...frame.bytes, 0x70]),
                };
            else if (fault === "HID ID mismatch") frame.bytes[0] = 5;
            else if (fault === "response class mismatch") frame.bytes[1] = 0x83;
            else if (fault === "missing explicit framing")
                events[1] = {
                    ...frame,
                    framing: "payload-only",
                    bytes: frame.bytes.slice(1),
                };
            else events[1] = { ...frame, clipped: true };

            expect(rehearseOemRgbReads(events, origin)).toMatchObject({
                outcome: "stopped",
                failedIntent,
                failure,
                archive: "discarded",
            });
        },
    );

    it("does not mix devices, sessions or switch labels", () => {
        const { origin, profile, frame } = fixture();
        for (const change of [
            { device: Symbol("other device") },
            { session: Symbol("other session") },
            { switchLabel: "mac" as const },
        ]) {
            expect(
                rehearseOemRgbReads(
                    [profile, { ...frame, origin: { ...origin, ...change } }],
                    origin,
                ),
            ).toMatchObject({
                failure: "session-changed",
                failedIntent: "palette-frame",
                archive: "discarded",
            });
        }
    });

    it("does not retry or publish an archive after a missing reply, error or disconnect", () => {
        const { origin, profile, frame } = fixture();
        for (const [tail, failure] of [
            [[], "missing-reply"],
            [[{ type: "read-error" }, frame], "read-error"],
            [[{ type: "disconnect" }, frame], "disconnect"],
        ] as const) {
            expect(
                rehearseOemRgbReads([profile, ...tail], origin),
            ).toMatchObject({
                outcome: "stopped",
                failure,
                failedIntent: "palette-frame",
                attempts: ["profile", "palette-frame"],
                archive: "discarded",
            });
        }
    });
});
