// SPDX-License-Identifier: GPL-3.0-or-later
// Closed file vocabulary. Only complete, ID-inclusive inbound envelopes.
// Bounds follow the Task 07 OEM rehearsal, not a prediction of wire lengths.
export const format = "air75-rgb-pair-v1";
export const maxFile = 16384;
export const intents = ["profile", "palette"] as const;
export type Intent = (typeof intents)[number];
const shapes = {
    profile: { minimum: 8 + 254, command: 0x83 },
    palette: { minimum: 8 + 1024, command: 0x88 },
};

export class InvalidRecord extends Error {}
export function requireValid(ok: unknown, code: string): asserts ok {
    if (!ok) throw new InvalidRecord(code);
}

function object<K extends string>(value: unknown, ...keys: K[]) {
    requireValid(
        value &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            Object.keys(value).length === keys.length &&
            keys.every((k) => Object.hasOwn(value, k)),
        "invalid-fields",
    );
    return value as Record<K, unknown>;
}

function choice<const T extends readonly string[]>(
    v: unknown,
    ...options: T
): T[number] {
    requireValid(
        typeof v === "string" && options.includes(v),
        "unsupported-label",
    );
    return v;
}

export function controls(input: unknown) {
    const c = object(
        input,
        "model",
        "link",
        "release",
        "switch",
        "profile",
        "mode",
        "brightness",
        "mixed",
    );
    requireValid(
        c.brightness === "unknown" ||
            (typeof c.brightness === "number" &&
                Number.isSafeInteger(c.brightness) &&
                c.brightness >= 0 &&
                c.brightness <= 100),
        "invalid-brightness",
    );
    return {
        model: choice(c.model, "air75-v1"),
        link: choice(c.link, "wired-usb"),
        release: choice(c.release, "0x0124", "0x0119", "0x0110", "unknown"),
        switch: choice(c.switch, "mac", "win", "unknown"),
        profile: choice(c.profile, "1", "2", "3", "global", "unknown"),
        mode: choice(c.mode, "static", "other", "unknown"),
        brightness: c.brightness,
        mixed: choice(c.mixed, "off", "on", "unknown"),
    };
}
export type Controls = ReturnType<typeof controls>;

export type Envelope = {
    intent: Intent;
    framing: "id-inclusive";
    observedLength: number;
    lengthBasis: "returned-count" | "capacity-only" | "unknown";
    freshness: "supported" | "unknown";
    correlation: "supported" | "unknown";
    clipped: false;
    bytes: Uint8Array;
};

// Validation shared by the observation sequencer and the offline importer.
// Never convert a payload-only view, a keymap, or a SET image.
export function envelope(input: unknown, intent: Intent): Envelope {
    const e = object(
        input,
        "intent",
        "framing",
        "observedLength",
        "lengthBasis",
        "freshness",
        "correlation",
        "clipped",
        "bytes",
    );
    requireValid(e.intent === intent, "wrong-intent");
    requireValid(e.framing === "id-inclusive", "unknown-framing");
    requireValid(e.clipped === false, "clipped-or-unknown");
    const shape = shapes[intent];
    requireValid(
        e.bytes instanceof Uint8Array &&
            e.bytes.length === e.observedLength &&
            e.bytes.length >= shape.minimum &&
            e.bytes.length <= 1032,
        "unsupported-length",
    );
    const bytes = new Uint8Array(e.bytes);
    requireValid(bytes[0] === 6, "wrong-id");
    requireValid(bytes[1] === shape.command, "wrong-command");
    return {
        intent,
        framing: e.framing,
        observedLength: bytes.length,
        clipped: e.clipped,
        lengthBasis: choice(
            e.lengthBasis,
            "returned-count",
            "capacity-only",
            "unknown",
        ),
        freshness: choice(e.freshness, "supported", "unknown"),
        correlation: choice(e.correlation, "supported", "unknown"),
        bytes,
    };
}

export type Observation = {
    source: "synthetic" | "raw-inbound";
    context: Controls;
    profile: Envelope;
    palette: Envelope;
};
export type Pair = {
    session: "same" | "different" | "unknown";
    visual:
        | "one-visible-static-fn-right"
        | "no-visible-change"
        | "other"
        | "unknown";
    before: Observation;
    after: Observation;
};

function observation(input: unknown, start: number): Observation {
    const o = object(input, "source", "context", "replies");
    const replies = o.replies;
    requireValid(
        Array.isArray(replies) && replies.length === 2,
        "incomplete-or-extra-replies",
    );
    function parse(raw: unknown, intent: Intent, ordinal: number) {
        const r = object(
            raw,
            "request",
            "completion",
            "intent",
            "framing",
            "observedLength",
            "lengthBasis",
            "freshness",
            "correlation",
            "clipped",
            "hex",
        );
        const { request, completion, hex, ...metadata } = r;
        requireValid(
            request === ordinal && completion === ordinal,
            "stale-or-unordered",
        );
        requireValid(
            typeof hex === "string" &&
                hex.length <= 2064 &&
                hex.length % 2 === 0 &&
                !/[^0-9a-fA-F]/.test(hex),
            "invalid-hex",
        );
        return envelope(
            { ...metadata, bytes: Buffer.from(hex, "hex") },
            intent,
        );
    }
    return {
        source: choice(o.source, "synthetic", "raw-inbound"),
        context: controls(o.context),
        profile: parse(replies[0], "profile", start),
        palette: parse(replies[1], "palette", start + 1),
    };
}

export function parsePair(data: Uint8Array): Pair {
    requireValid(data.length <= maxFile, "file-too-large");
    // The vocabulary never needs escapes. Count member separators before
    // JSON.parse can discard duplicate names. No valid string contains ':'.
    const text = Buffer.from(data).toString("latin1");
    requireValid(!/[^\x20-\x7e\t\r\n]|\\/.test(text), "unsupported-encoding");
    // Exclude quoted content from structural checks. Limit numeric fields
    // to decimal integers so rounding cannot turn a bad ordinal into a match.
    const structure = text.replace(/"[^"]*"/g, '""');
    requireValid(!/[0-9][.eE]|[+-]/.test(structure), "invalid-number");
    let depth = 0;
    for (const ch of structure) {
        if (ch === "[" || ch === "{") requireValid(++depth <= 8, "too-deep");
        if (ch === "]" || ch === "}") depth--;
    }
    let members = 0;
    let raw: unknown;
    try {
        raw = JSON.parse(text, (_, value: unknown) => {
            if (value && typeof value === "object" && !Array.isArray(value))
                members += Object.keys(value).length;
            return value;
        });
    } catch {
        throw new InvalidRecord("invalid-json");
    }
    requireValid(members === structure.split(":").length - 1, "ambiguous-json");
    const p = object(raw, "format", "session", "visual", "before", "after");
    requireValid(p.format === format, "wrong-format");
    return {
        session: choice(p.session, "same", "different", "unknown"),
        visual: choice(
            p.visual,
            "one-visible-static-fn-right",
            "no-visible-change",
            "other",
            "unknown",
        ),
        before: observation(p.before, 1),
        after: observation(p.after, 3),
    };
}
