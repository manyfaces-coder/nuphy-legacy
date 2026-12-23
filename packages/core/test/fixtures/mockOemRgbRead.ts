// SPDX-License-Identifier: GPL-3.0-or-later
// Test-only model of the two OEM read intents, not a HID adapter or packet builder.

export type ReadIntent = "profile" | "palette-frame";

export type MockSession = {
    device: symbol;
    session: symbol;
    switchLabel: "win" | "mac";
};

type MockReply = {
    type: "reply";
    intent: ReadIntent;
    origin: MockSession;
    framing: "id-inclusive" | "payload-only";
    clipped: boolean;
    bytes: Uint8Array;
};

export type MockEvent = MockReply | { type: "disconnect" | "read-error" };

type Failure =
    | "missing-reply"
    | "disconnect"
    | "read-error"
    | "wrong-intent"
    | "session-changed"
    | "unknown-framing"
    | "clipped"
    | "length-outside-model"
    | "wrong-report-id"
    | "wrong-command";

const intentSequence = [
    // Byte counts in a script's observed ID-inclusive envelope. These are
    // the spans consumed by the OEM code, not inferred actual reply lengths.
    { intent: "profile", command: 0x83, minimum: 8 + 254 },
    { intent: "palette-frame", command: 0x88, minimum: 8 + 1024 },
] as const;

// HidD_GetFeature's caller-provided Windows buffer, not the USB transfer length.
const oemBufferCapacity = 1032;

function sameSession(a: MockSession, b: MockSession) {
    return (
        a.device === b.device &&
        a.session === b.session &&
        a.switchLabel === b.switchLabel
    );
}

function roundTrip(
    opaque: readonly Uint8Array[],
    original: readonly Uint8Array[],
) {
    const serialized = JSON.stringify(opaque.map((bytes) => [...bytes]));
    const restored = JSON.parse(serialized) as number[][];
    return (
        restored.length === original.length &&
        restored.every((bytes, i) => {
            const source = original[i]!;
            return (
                bytes.length === source.length &&
                bytes.every((byte, j) => byte === source[j])
            );
        })
    );
}

export function rehearseOemRgbReads(
    events: readonly MockEvent[],
    expected: MockSession,
) {
    const attempts: ReadIntent[] = [];
    const replies: { intent: ReadIntent; observedBytes: number }[] = [];
    const opaque: Uint8Array[] = [];
    const original: Uint8Array[] = [];
    const summary = {
        format: "air75-oem-rgb-read-mock-v1",
        source: "synthetic-id-inclusive-envelope",
        wireLength: "unverified",
        identity: "unverified",
        freshness: "unverified",
        restore: "blocked",
        attempts,
        replies,
    } as const;

    const fail = (intent: ReadIntent, failure: Failure) =>
        ({
            ...summary,
            outcome: "stopped",
            failedIntent: intent,
            failure,
            archive: "discarded",
        }) as const;

    for (const { intent, command, minimum } of intentSequence) {
        // Count only a logical read intent: no raw command or write method exists.
        const event = events[attempts.length];
        attempts.push(intent);
        if (!event) return fail(intent, "missing-reply");
        if (event.type !== "reply") return fail(intent, event.type);
        if (!sameSession(expected, event.origin))
            return fail(intent, "session-changed");
        if (event.intent !== intent) return fail(intent, "wrong-intent");
        if (event.framing !== "id-inclusive")
            return fail(intent, "unknown-framing");
        if (event.clipped) return fail(intent, "clipped");

        const { bytes } = event;
        if (bytes.length < minimum || bytes.length > oemBufferCapacity)
            return fail(intent, "length-outside-model");
        if (bytes[0] !== 6) return fail(intent, "wrong-report-id");
        if (bytes[1] !== command) return fail(intent, "wrong-command");

        // Retain the actual envelope, including unknown header or tail bytes.
        // Never reconstruct bytes at the end or convert to an outgoing image.
        opaque.push(bytes.slice());
        original.push(bytes);
        replies.push({ intent, observedBytes: bytes.length });
    }

    return {
        ...summary,
        outcome: "completed",
        archive: roundTrip(opaque, original)
            ? "exact-synthetic-roundtrip"
            : "roundtrip-failed",
    } as const;
}
