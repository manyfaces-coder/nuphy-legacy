// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, expect, it, vi } from "vitest";
import { observe, type Reply } from "../diagnostic/reader.js";
import { compare } from "../diagnostic/compare.js";
import { envelope, parsePair, type Pair } from "../diagnostic/records.js";
import {
    Simulation,
    example,
    simulate,
    scenarios,
} from "../diagnostic/simulation.js";

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});
const signal = () => new AbortController().signal;
const decode = (record: unknown) =>
    parsePair(Buffer.from(JSON.stringify(record)));
const file = async () =>
    example((await simulate("parameter-only", signal())).pair);

it("uses only two logical reads per observation and preserves every envelope", async () => {
    const forbidden = vi.fn(() => {
        throw Error("unexpected I/O");
    });
    vi.stubGlobal("navigator", {
        get hid() {
            return forbidden();
        },
        get usb() {
            return forbidden();
        },
    });
    vi.stubGlobal("fetch", forbidden);
    for (const scenario of scenarios) {
        const { pair, calls } = await simulate(scenario, signal());
        expect(calls).toEqual(["profile", "palette", "profile", "palette"]);
        const archived = decode(example(pair));
        expect(archived).toEqual(pair);
        const report = compare(archived);
        const expected = {
            "last-byte": "unknown-region-or-pattern",
            "unknown-region": "unknown-region-or-pattern",
            "length-change": "inconclusive",
        } as const;
        expect(report.interpretation.outcome).toBe(
            scenario in expected
                ? expected[scenario as keyof typeof expected]
                : scenario,
        );
        expect(report.interpretation.physicalAccess).toBe("blocked");
        expect(report.interpretation.freshnessVerified).toBe(false);
        expect(JSON.stringify(report)).not.toMatch(
            /"hex"|"bytes"|deviceId|serial|[a-f0-9]{16}/i,
        );
        expect(archived).toEqual(pair);
    }
    expect(forbidden).not.toHaveBeenCalled();
});

it("copies the declared view, including the complete 8–28 preamble, even if the producer later overwrites its backing store", async () => {
    const { pair } = await simulate("unchanged", signal());
    // Synthetic analogue of the 14F4 preamble difference.
    const preamble = Uint8Array.from({ length: 21 }, (_, i) =>
        i < 9 ? 0 : 17 * i,
    );
    const scratch = Buffer.alloc(1050, 255);
    const view = scratch.subarray(9, 1041);
    view.set(pair.before.palette.bytes);
    view.set(preamble, 8);
    const saved = envelope({ ...pair.before.palette, bytes: view }, "palette");
    scratch.fill(0);
    expect(Array.from(saved.bytes.slice(8, 29))).toEqual([...preamble]);
    expect(saved.bytes).toHaveLength(1032);
    pair.before.palette = saved;
    pair.after.palette.bytes.fill(0, 8, 29);
    const summary = compare(decode(example(pair)));
    expect(summary.palette.differentPositions).toBe(12);
    expect(summary.interpretation.hypothesis).toBe("none");
});

it.each([
    ["profile", "0603b6" + "00".repeat(1029)],
    ["palette", "0608b8" + "00".repeat(1029)],
] as const)(
    "refuses an outbound %s envelope even when mislabeled inbound",
    async (intent, hex) => {
        const input = await file();
        const r = input.before.replies[intent === "profile" ? 0 : 1]!;
        r.hex = hex;
        r.observedLength = 1032;
        expect(() => decode(input)).toThrow("wrong-command");
    },
);

it("compares unknown headers, preamble, tail, one-sided zeros and the last byte", async () => {
    const { pair } = await simulate("length-change", signal());
    pair.after.profile.bytes[262] = 0;
    for (const i of [2, 7, 8, 28, 30, 1016, 1031])
        pair.after.palette.bytes[i]! ^= 1;
    pair.after.profile.bytes[261]! ^= 1;
    const report = compare(decode(example(pair)));
    expect(report.profile.rangesInclusive).toEqual([[261, 262]]);
    expect(report.profile.before.observedLength).toBe(262);
    expect(report.profile.after.observedLength).toBe(263);
    expect(report.palette.rangesInclusive).toEqual([
        [2, 2],
        [7, 8],
        [28, 28],
        [30, 30],
        [1016, 1016],
        [1031, 1031],
    ]);
    expect(report.interpretation.blockers).toContain("different-lengths");
    expect(report.interpretation.hypothesis).toBe("none");
});

it.each([
    [38, 0, 5, "selector-candidate"],
    [161, 1, 7, "none"],
    [161, 0, 16, "none"],
    [162, 0, 1, "none"],
] as const)(
    "constrains the selector hypothesis at %i (%i to %i)",
    async (i, a, b, expected) => {
        const { pair } = await simulate("unchanged", signal());
        pair.before.profile.bytes[i] = a;
        pair.after.profile.bytes[i] = b;
        expect(compare(pair).interpretation.hypothesis).toBe(expected);
    },
);
it.each([
    [29, 31, true],
    [49, 50, false],
    [533, 534, true],
    [535, 536, false],
    [554, 555, false],
] as const)("checks triple boundaries at %i and %i", async (a, b, match) => {
    const { pair } = await simulate("unchanged", signal());
    pair.after.palette.bytes[a]! ^= 1;
    pair.after.palette.bytes[b]! ^= 1;
    expect(compare(pair).interpretation.hypothesis).toBe(
        match ? "stored-color-candidate" : "none",
    );
});

const uncertainty: [string, (p: Pair) => void][] = [
    ["session", (p) => (p.session = "different")],
    ["session", (p) => (p.session = "unknown")],
    ["visual-step", (p) => (p.visual = "unknown")],
    ["visual-step", (p) => (p.visual = "no-visible-change")],
    ["release", (p) => (p.after.context.release = "0x0119")],
    ["profile", (p) => (p.before.context.profile = "unknown")],
    ["switch", (p) => (p.after.context.switch = "win")],
    ["mode", (p) => (p.before.context.mode = "other")],
    ["brightness", (p) => (p.after.context.brightness = 51)],
    ["mixed", (p) => (p.before.context.mixed = "on")],
    ["freshness", (p) => (p.before.palette.freshness = "unknown")],
    ["correlation", (p) => (p.after.profile.correlation = "unknown")],
    ["length-basis", (p) => (p.before.profile.lengthBasis = "capacity-only")],
    ["provenance", (p) => (p.after.source = "raw-inbound")],
];
it.each(uncertainty)(
    "reports offsets but withholds interpretation for %s",
    async (reason, mutate) => {
        const input = await file();
        const p = decode(input);
        mutate(p);
        const report = compare(p);
        expect(report.profile.rangesInclusive).toEqual([[161, 161]]);
        expect(report.interpretation).toMatchObject({
            outcome: "inconclusive",
            hypothesis: "none",
        });
        expect(report.interpretation.blockers).toContain(reason);
    },
);

it("keeps source claims separate and does not export raw imports as examples", async () => {
    const input = await file();
    for (const state of [input.before, input.after])
        Object.assign(state, { source: "raw-inbound" });
    input.after.replies[1]!.freshness = "unknown";
    const pair = decode(input);
    expect(compare(pair).provenance).toEqual(["raw-inbound", "raw-inbound"]);
    expect(compare(pair).interpretation.outcome).toBe("inconclusive");
    expect(() => example(pair)).toThrow("synthetic-only");
});

it("rejects missing, duplicate, reordered, clipped or malformed records and unsupported provenance", async () => {
    const data = await file();
    for (const patch of [
        { observedLength: 261 },
        { clipped: true },
        { framing: "payload-only" },
        { intent: "palette" },
        { request: 3 },
        { completion: 2 },
        { serial: "private" },
        { hex: "00f" },
        { hex: "xx" },
        { hex: "0683" },
        { hex: "0683" + "ab".repeat(1031), observedLength: 1033 },
        { freshness: "stale" },
    ]) {
        const copy = structuredClone(data);
        Object.assign(copy.before.replies[0]!, patch);
        expect(() => decode(copy)).toThrow();
    }
    for (const replies of [
        [],
        data.after.replies.slice(1),
        data.before.replies,
        [...data.after.replies].reverse(),
        [...data.after.replies, data.after.replies[0]],
    ]) {
        expect(() =>
            decode({ ...data, after: { ...data.after, replies } }),
        ).toThrow();
    }
    expect(() =>
        decode({ ...data, before: { ...data.before, source: "outbound" } }),
    ).toThrow();
    expect(() => decode({ keys: {}, mackeys: {} })).toThrow();
    expect(() => parsePair(Buffer.alloc(16385))).toThrow("file-too-large");
    expect(() =>
        parsePair(
            Buffer.from(
                JSON.stringify(data).replace(
                    '{"format"',
                    '{"format":"ignored","format"',
                ),
            ),
        ),
    ).toThrow("ambiguous-json");
});

const faults: [string, (reply: Reply, io: Simulation) => void][] = [
    ["wrong-command", (r) => (r.result.bytes[1] = 0x88)],
    ["wrong-id", (r) => (r.result.bytes[0] = 5)],
    ["wrong-intent", (r) => (r.result.intent = "palette")],
    ["unsupported-length", (r) => (r.result.observedLength = 263)],
    ["clipped-or-unknown", (r) => Object.assign(r.result, { clipped: true })],
    ["unknown-framing", (r) => Object.assign(r.result, { framing: "unknown" })],
    ["stale-completion", (r) => (r.token = Symbol())],
    ["stale-completion", (r) => (r.generation = Symbol())],
    ["stale-completion", (r) => (r.device = Symbol())],
    ["ambiguous-reply", (r) => (r.result.correlation = "unknown")],
    ["ambiguous-reply", (r) => (r.result.freshness = "unknown")],
    ["ambiguous-reply", (r) => (r.result.lengthBasis = "capacity-only")],
    ["disconnected", (_, io) => (io.state.connected = false)],
    ["reservation-lost", (_, io) => (io.state.reservation = null)],
    ["context-changed", (_, io) => (io.state.reservation = Symbol())],
    ["context-changed", (_, io) => (io.state.generation = Symbol())],
    ["context-changed", (_, io) => (io.state.device = Symbol())],
    ["context-changed", (_, io) => (io.state.context.switch = "win")],
    ["ambiguous", (_, io) => (io.state.candidates = 2)],
];
it.each(faults)(
    "never schedules a second intent after %s",
    async (code, mutate) => {
        const io = new Simulation();
        const read = io.read.bind(io);
        io.read = async (request) => {
            const reply = await read(request);
            mutate(reply, io);
            return reply;
        };
        await expect(observe(io, signal())).rejects.toThrow(code);
        expect(io.calls).toEqual(["profile"]);
    },
);

it("refuses ambiguity or pre-cancellation before the first attempt", async () => {
    const io = new Simulation();
    await expect(observe(io, AbortSignal.abort())).rejects.toThrow("cancelled");
    io.state.candidates = 2;
    await expect(observe(io, signal())).rejects.toThrow("ambiguous");
    expect(io.calls).toEqual([]);
});

it("rejects a duplicate completion and never retries either intent", async () => {
    const io = new Simulation();
    const read = io.read.bind(io);
    let first: Reply;
    io.read = async (request) => {
        const r = await read(request);
        if (r.result.intent === "profile") first = r;
        return first;
    };
    await expect(observe(io, signal())).rejects.toThrow("stale-completion");
    expect(io.calls).toEqual(["profile", "palette"]);
});

it.each(["cancelled", "timeout", "invalidated"] as const)(
    "quarantines a pending operation after %s through late settlement",
    async (reason) => {
        vi.useFakeTimers();
        const io = new Simulation();
        const controller = new AbortController();
        const read = io.read.bind(io);
        let release!: () => void;
        const pending = new Promise<void>((resolve) => (release = resolve));
        io.read = async (request) => {
            const reply = await read(request);
            await pending; // transport deliberately ignores cancellation
            return reply;
        };
        const task = observe(io, controller.signal, 40);
        const check = expect(task).rejects.toThrow(reason);
        await expect(observe(io, signal())).rejects.toThrow("busy");
        if (reason === "cancelled") controller.abort();
        if (reason === "invalidated") io.invalidation.abort();
        if (reason === "timeout") await vi.advanceTimersByTimeAsync(41);
        await check;
        const other = new Simulation();
        await expect(observe(other, signal())).rejects.toThrow("busy");
        expect(other.calls).toEqual([]);
        expect(io.calls).toEqual(["profile"]);
        release();
        await vi.advanceTimersByTimeAsync(100);
        expect(io.calls).toEqual(["profile"]);
        await observe(other, signal());
        expect(other.calls).toEqual(["profile", "palette"]);
    },
);

it("stops if the second reply belongs to a disconnected session or the transport fails", async () => {
    for (const intent of ["profile", "palette"] as const) {
        const io = new Simulation();
        const read = io.read.bind(io);
        io.read = async (request) => {
            const reply = await read(request);
            if (request.intent === intent) {
                if (intent === "profile") throw new Error("read-error");
                io.state.connected = false;
            }
            return reply;
        };
        await expect(observe(io, signal())).rejects.toThrow(
            intent === "profile" ? "read-error" : "disconnected",
        );
        expect(io.calls).toEqual(
            intent === "profile" ? ["profile"] : ["profile", "palette"],
        );
    }
});

it("rejects ambiguous numeric ordinals, nested and malformed JSON without echoing input", async () => {
    const text = JSON.stringify(await file());
    expect(() =>
        parsePair(
            Buffer.from(
                text.replace(
                    '"completion":1',
                    '"completion":1.00000000000000001',
                ),
            ),
        ),
    ).toThrow("invalid-number");
    expect(() => parsePair(Buffer.from("[".repeat(9)))).toThrow("too-deep");
    expect(() => parsePair(Buffer.from('{"private"'))).toThrow(
        /^invalid-json$/,
    );
});

it("reports deltas through the full 1032-byte profile and treats capacity as uncertain", async () => {
    const data = await file();
    for (const state of [data.before, data.after]) {
        const profile = state.replies[0]!;
        profile.observedLength = 1032;
        profile.lengthBasis = "capacity-only";
        profile.hex = profile.hex.padEnd(2064, "0");
    }
    const profile = data.after.replies[0]!;
    profile.hex = profile.hex.slice(0, -2) + "ab";
    const report = compare(decode(data));
    expect(report.profile.rangesInclusive).toEqual([
        [161, 161],
        [1031, 1031],
    ]);
    expect(report.interpretation.outcome).toBe("inconclusive");
});
