// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";

type MockResponse = {
    request: "config" | "frame";
    switchLabel: "mac" | "win";
    session: symbol;
    bytes: Uint8Array;
};

// Reported read shape on one 0x0119 board (Task 07). Model these as
// synthetic envelopes, not as validation rules for any physical device.
const shapes = [
    {
        request: "config",
        prefix: [6, 0x83, 0xb6],
        length: 262,
        headerReplaced: 14,
    },
    { request: "frame", prefix: [6, 0x88, 0], length: 1032, headerReplaced: 8 },
] as const;

function rehearsal(
    responses: readonly MockResponse[],
    session: symbol,
    switchLabel: MockResponse["switchLabel"],
) {
    if (
        responses.length !== shapes.length ||
        !shapes.every(({ request, prefix, length }, i) => {
            const response = responses[i];
            return (
                response?.request === request &&
                response.session === session &&
                response.switchLabel === switchLabel &&
                response.bytes.length === length &&
                prefix.every((value, j) => response.bytes[j] === value)
            );
        })
    ) {
        return null;
    }

    // The copies represent the observed envelopes, not rewritten SET packets.
    const opaqueArchive = responses.map(({ bytes }) => bytes.slice());
    return {
        opaqueArchive,
        identity: "unverified",
        freshness: "unverified",
        restore: "blocked",
        coverage: shapes.map(({ request, length, headerReplaced }) => ({
            request,
            replacedHeaderBytes: headerReplaced,
            observedBodyRange: [headerReplaced, length],
            missingTailBytes: 1032 - length,
        })),
    } as const;
}

function fixture(switchLabel: MockResponse["switchLabel"] = "win") {
    const session = Symbol("mock session");
    const responses = shapes.map(({ request, prefix, length }, reportIndex) => {
        const bytes = Uint8Array.from(
            { length },
            (_, i) => (i * 37 + reportIndex + 71) & 0xff,
        );
        bytes.set(prefix);
        return { request, switchLabel, session, bytes };
    });
    return { session, responses, switchLabel };
}

describe("offline RGB recovery evidence rehearsal", () => {
    it.each(["win", "mac"] as const)(
        "retains every observed byte in the synthetic %s session",
        (mode) => {
            const { session, responses } = fixture(mode);
            const result = rehearsal(responses, session, mode)!;
            const original = responses.map(({ bytes }) => bytes.slice());
            const encoded = JSON.stringify(
                result.opaqueArchive.map((bytes) => [...bytes]),
            );
            const decoded = (JSON.parse(encoded) as number[][]).map((bytes) =>
                Uint8Array.from(bytes),
            );
            for (const { bytes } of responses) bytes.fill(0);
            expect(decoded).toEqual(original);
            expect(result.opaqueArchive).toEqual(original);
            expect(result).toMatchObject({
                identity: "unverified",
                freshness: "unverified",
                restore: "blocked",
                coverage: [
                    {
                        request: "config",
                        replacedHeaderBytes: 14,
                        observedBodyRange: [14, 262],
                        missingTailBytes: 770,
                    },
                    {
                        request: "frame",
                        replacedHeaderBytes: 8,
                        observedBodyRange: [8, 1032],
                        missingTailBytes: 0,
                    },
                ],
            });
        },
    );

    it("keeps two raw headers distinct even if their projected body is identical", () => {
        const { session, responses, switchLabel } = fixture();
        const a = rehearsal(responses, session, switchLabel)!;
        responses[0]!.bytes[7] ^= 0xff;
        responses[1]!.bytes[7] ^= 0xff;
        const b = rehearsal(responses, session, switchLabel)!;
        for (let i = 0; i < shapes.length; i++) {
            const [from, to] = a.coverage[i]!.observedBodyRange;
            const original = a.opaqueArchive[i]!;
            const other = b.opaqueArchive[i]!;
            expect(other).not.toEqual(original);
            expect(other.slice(from, to)).toEqual(original.slice(from, to));
        }
        expect(b.restore).toBe("blocked");
    });

    it("rejects missing, repeated, or reversed stages and context changes", () => {
        const { session, responses, switchLabel } = fixture();
        const [config, frame] = [responses[0]!, responses[1]!];
        for (const pair of [
            [config],
            [config, frame, frame],
            [config, config],
            [frame, config],
            [config, { ...frame, switchLabel: "mac" as const }],
            [config, { ...frame, session: Symbol("other session") }],
        ]) {
            expect(rehearsal(pair, session, switchLabel)).toBeNull();
        }
    });

    it.each([0, 1])(
        "rejects truncated, padded, misidentified or wrong-kind response %i",
        (index) => {
            const { session, responses, switchLabel } = fixture();
            const correct = responses[index]!.bytes;
            const larger = new Uint8Array(correct.length + 1);
            larger.set(correct);
            const wrongId = correct.slice();
            wrongId[0] = 5;
            const wrongKind = correct.slice();
            wrongKind[1] = index === 0 ? 0x88 : 0x83;
            for (const bytes of [
                correct.slice(0, -1),
                larger,
                wrongId,
                wrongKind,
            ]) {
                const altered = [...responses];
                altered[index] = { ...responses[index]!, bytes };
                expect(rehearsal(altered, session, switchLabel)).toBeNull();
            }
        },
    );
});
