// SPDX-License-Identifier: GPL-3.0-or-later
// Private bridge through actual feature-report adapter. Memory, requests, framing
// and failure decisions below are independent of the product's report builders.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AIR75, type KeyboardMode } from "@nuphy-legacy/core";

beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("location", { protocol: "http:", hostname: "127.0.0.1" });
    vi.stubGlobal("isSecureContext", true);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});
function gate<T>() {
    let release!: (value: T) => void;
    const promise = new Promise<T>((r) => (release = r));
    return { promise, release };
}
function fake() {
    const memory = {
        win: [...AIR75.defaultKeymap.win],
        mac: [...AIR75.defaultKeymap.mac],
    };
    memory.win[250] = 0xfabe1234;
    memory.mac[250] = 0xdeadbeef;
    memory.mac[94] = 0x16080000;
    let mode: KeyboardMode = "win";
    const sets: Uint8Array[] = [];
    const gets: KeyboardMode[] = [];
    const d = {
        opened: false,
        vendorId: 0x05ac,
        productId: 0x024f,
        productName: "Air75",
        collections: [
            {
                usagePage: 0xff00,
                usage: 1,
                featureReports: [
                    { reportId: 5, items: [{ reportSize: 8, reportCount: 5 }] },
                    {
                        reportId: 6,
                        items: [{ reportSize: 8, reportCount: 1031 }],
                    },
                ],
            },
        ],
        open: vi.fn(async () => {
            d.opened = true;
        }),
        close: vi.fn(async () => {
            d.opened = false;
        }),
        onGet: null as
            | null
            | ((n: number, view: DataView) => DataView | Promise<DataView>),
        onWrite: null as null | ((apply: () => void) => void),
        sendFeatureReport: vi.fn(async (id: number, data: Uint8Array) => {
            expect(d.opened).toBe(true);
            const bytes = Uint8Array.from([id, ...data]);
            if (id === 5) {
                mode = bytes[2] === 0xd4 ? "mac" : "win";
                expect([...bytes]).toEqual([
                    5,
                    0x84,
                    mode === "mac" ? 0xd4 : 0xd8,
                    0,
                    0,
                    0,
                ]);
                gets.push(mode);
                return;
            }
            expect(id).toBe(6);
            sets.push(bytes);
            const m = bytes[2] === 0xd4 ? "mac" : "win";
            expect([...bytes.slice(0, 8)]).toEqual([
                6,
                4,
                m === "mac" ? 0xd4 : 0xd8,
                0,
                0x40,
                0,
                0,
                0,
            ]);
            expect(bytes.length).toBe(1032);
            const apply = () => {
                const v = new DataView(bytes.buffer, 8);
                memory[m] = Array.from({ length: 256 }, (_, i) =>
                    v.getUint32(4 * i, true),
                );
            };
            if (d.onWrite) d.onWrite(apply);
            else apply();
        }),
        receiveFeatureReport: vi.fn(async (id: number): Promise<DataView> => {
            expect(id).toBe(6);
            expect(d.opened).toBe(true);
            const v = new DataView(new ArrayBuffer(1040), 4, 1032);
            v.setUint8(0, 6);
            v.setUint8(1, 0x93);
            v.setUint8(2, mode === "mac" ? 0x30 : 0x60);
            memory[mode].forEach((w, i) => v.setUint32(8 + 4 * i, w, true));
            return d.onGet ? await d.onGet(gets.length, v) : v;
        }),
    };
    return { d, memory, sets, gets };
}
async function setup() {
    const b = await import("../src/privateBridge.js"),
        f = fake();
    const chooser = vi.fn(async () => [f.d]);
    let held = false;
    const locks = {
        request: vi.fn(
            async (
                _name: string,
                options: { mode: string; ifAvailable: boolean },
                cb: (token: object | null) => Promise<unknown>,
            ) => {
                expect(options).toEqual({
                    mode: "exclusive",
                    ifAvailable: true,
                });
                if (held) return cb(null);
                held = true;
                try {
                    return await cb({});
                } finally {
                    held = false;
                }
            },
        ),
    };
    vi.stubGlobal("navigator", { hid: { requestDevice: chooser }, locks });
    await b.connect();
    const profile = (await b.readCurrentRemaps())!;
    const backup = await b.exportSnapshot();
    b.markPrivateDownloadIssued(backup);
    profile.mackeys.end = { key: "s" };
    const review = () =>
        b.preparePrivateReview("apply", "mac", profile, backup);
    return { ...f, b, profile, backup, review, locks };
}
it("one whole changed-mode report and separate recovery to actual Command+S; original backup and 511 words preserved", async () => {
    const { b, review, memory, sets, gets, backup, profile } = await setup();
    const original = structuredClone(memory);
    const plan = await review();
    expect(sets).toHaveLength(0);
    const first = b.confirmPrivateReview(plan);
    expect(await b.confirmPrivateReview(plan)).toEqual({
        status: "not-attempted",
        code: "busy",
    });
    expect(await first).toEqual({ status: "matched", code: "matched" });
    expect(gets).toEqual([
        "win",
        "mac",
        "win",
        "mac",
        "mac",
        "mac",
        "win",
        "mac",
    ]);
    expect(sets).toHaveLength(1);
    const reference = structuredClone(original);
    reference.mac[94] = 0x16000000;
    expect(memory).toEqual(reference);
    expect(b.currentPrivateRemaps()?.mackeys.end).toEqual({ key: "s" });
    expect(await b.exportSnapshot()).toBe(backup);
    await b.readCurrentRemaps();
    expect(b.privateStatus().canRestore).toBe(true);
    await expect(review()).rejects.toThrow("restore");
    const back = await b.preparePrivateReview(
        "restore",
        "mac",
        profile,
        backup,
    );
    expect(back.diff[0]?.after).toBe(0x16080000);
    expect(await b.confirmPrivateReview(back)).toEqual({
        status: "matched",
        code: "matched",
    });
    expect(sets.length).toBe(2);
    expect(memory).toEqual(original);
    expect(b.privateStatus().canRestore).toBe(false);
});
it("no transfer for no-op, cancelled, forged, changed-file, reused consent, or wrong origin", async () => {
    const { b, review, sets, gets, backup, profile } = await setup();
    const noop = await b.preparePrivateReview(
        "apply",
        "mac",
        b.currentPrivateRemaps(),
        backup,
    );
    expect(await b.confirmPrivateReview(noop)).toEqual({
        status: "not-attempted",
        code: "no-change",
    });
    expect(gets.length).toBe(2);
    const invalid = await review();
    b.invalidatePrivateReview();
    expect((await b.confirmPrivateReview(invalid)).code).toBe("stale");
    const p = await review();
    expect((await b.confirmPrivateReview({ ...p })).code).toBe("stale");
    await expect(
        b.preparePrivateReview("apply", "mac", profile, "{}"),
    ).rejects.toThrow("backup");
    expect((await b.confirmPrivateReview(p)).code).toBe("stale");
    const fresh = await review();
    vi.stubGlobal("location", {
        protocol: "https:",
        hostname: "not-local.test",
    });
    expect((await b.confirmPrivateReview(fresh)).code).toBe("origin");
    expect(sets).toHaveLength(0);
});
it.each([
    "ambiguous",
    "descriptor",
    "wrong-model",
    "wrong-id",
    "ambiguous-collection",
    "foreign-report",
])("rejects %s chooser before opening", async (why) => {
    const { b, d } = await setup();
    const n = d.open.mock.calls.length;
    if (why === "descriptor")
        d.collections[0]!.featureReports[1]!.items[0]!.reportCount = 1024;
    if (why === "wrong-model") d.productName = "Air60";
    if (why === "wrong-id") d.vendorId = 1;
    if (why === "ambiguous-collection") d.collections.push(d.collections[0]!);
    if (why === "foreign-report")
        d.collections.push({ ...d.collections[0]!, usagePage: 0xff01 });
    vi.stubGlobal("navigator", {
        hid: {
            requestDevice: async () => (why === "ambiguous" ? [d, d] : [d]),
        },
    });
    await expect(b.connect()).rejects.toThrow();
    expect(d.open.mock.calls.length).toBe(n);
});
it.each([
    "busy",
    "disconnect",
    "stale-prime",
    "preflight-drift",
    "prime-drift",
    "wrong-id",
    "short",
    "foreign-header",
    "send-builder-mode",
    "send-builder-payload",
])("zero writes, no hidden retries on %s", async (why) => {
    const { b, d, review, memory, sets, gets } = await setup();
    const p = await review();
    if (why === "busy") d.opened = true;
    if (why === "disconnect") b.disconnect(d as unknown as HIDDevice);
    if (why === "preflight-drift") memory.win[250] = 0;
    d.onGet = (n, v) => {
        if (n === 5 && why === "stale-prime") b.invalidatePrivateReview();
        if (n === 5 && why === "prime-drift") v.setUint32(8 + 94 * 4, 0, true);
        if (n === 3 && why === "wrong-id") v.setUint8(0, 5);
        if (n === 3 && why === "short")
            return new DataView(v.buffer, v.byteOffset, 1031);
        if (n === 3 && why === "foreign-header") v.setUint8(6, 1);
        return v;
    };
    const { AIR75: actual } = await import("@nuphy-legacy/core");
    const original = actual.setKeymapHeader.mac[2]!;
    try {
        if (why === "send-builder-mode")
            (actual.setKeymapHeader.mac as number[])[2] = 0xd8;
        if (why === "send-builder-payload")
            (actual.keymapAliases as { from: number; to: number }[]).push({
                from: 1,
                to: 250,
            });
        const r = await b.confirmPrivateReview(p);
        expect(r.status).toBe("not-attempted");
        expect(sets).toHaveLength(0);
        expect(gets.length).toBeLessThanOrEqual(5);
        expect(b.privateStatus().stopped).toBe(false);
    } finally {
        (actual.setKeymapHeader.mac as number[])[2] = original;
        if (why === "send-builder-payload")
            (actual.keymapAliases as unknown[]).pop();
    }
});
it.each([
    "silent",
    "reject-before-effect",
    "reject-after-effect",
    "partial",
    "other-map",
    "disconnect",
    "stale-after",
    "bad-intermediate",
    "last-fails",
    "last-header",
    "close-fails",
])("one attempt then page-lifetime stop on %s", async (why) => {
    const { b, d, review, memory, sets, backup, profile } = await setup();
    const p = await review();
    d.onWrite = (apply) => {
        if (why === "reject-before-effect") throw new Error("no ACK");
        if (why !== "silent") apply();
        if (why === "reject-after-effect") throw new Error("no ACK");
        if (why === "partial") memory.mac[200] = 0xcafe;
        if (why === "other-map") memory.win[201] = 0xcafe;
        if (why === "disconnect") b.disconnect(d as unknown as HIDDevice);
        if (why === "stale-after") b.invalidatePrivateReview();
    };
    d.onGet = (n, v) => {
        if (n === 6 && why === "bad-intermediate") v.setUint8(0, 7);
        if (n === 8 && why === "last-fails") throw new Error("lost");
        if (n === 8 && why === "last-header") v.setUint8(5, 1);
        if (n === 8 && why === "close-fails")
            d.close.mockRejectedValueOnce(new Error("lost"));
        return v;
    };
    expect((await b.confirmPrivateReview(p)).status).toBe("uncertain");
    expect(sets).toHaveLength(1);
    expect(b.privateStatus()).toMatchObject({
        stopped: true,
        canRestore: false,
    });
    await expect(
        b.preparePrivateReview("restore", "mac", profile, backup),
    ).rejects.toThrow("stopped");
    b.invalidateKeyboard();
    await expect(b.connect()).rejects.toThrow("stopped");
    expect(sets).toHaveLength(1);
});
it("late final GET cannot revive an uncertain transaction or release the handle before cleanup", async () => {
    const { b, d, review, sets, gets } = await setup();
    const p = await review();
    const held = gate<DataView>(),
        last = gate<DataView>();
    d.onGet = (n, v) => {
        if (n === 8) {
            last.release(v);
            return held.promise;
        }
        return v;
    };
    vi.useFakeTimers();
    const result = b.confirmPrivateReview(p);
    await vi.waitFor(() => expect(sets).toHaveLength(1));
    await vi.advanceTimersByTimeAsync(150);
    const v = await last.promise;
    await vi.advanceTimersByTimeAsync(6100);
    expect(await result).toEqual({ status: "uncertain", code: "timeout" });
    expect(d.opened).toBe(true);
    expect((await b.diagnoseReads(new AbortController().signal)).error).toBe(
        "busy",
    );
    held.release(v);
    await vi.waitFor(() => expect(d.opened).toBe(false));
    expect(sets.length).toBe(1);
    expect(gets.length).toBe(8);
    expect(b.privateStatus().stopped).toBe(true);
});
it("failed restore (despite all original words in actual memory) is uncertain; never sends again", async () => {
    const { b, d, review, sets, profile, backup, memory } = await setup();
    const original = structuredClone(memory);
    await b.confirmPrivateReview(await review());
    const p = await b.preparePrivateReview("restore", "mac", profile, backup);
    d.onWrite = (apply) => {
        apply();
        throw new Error("lost");
    };
    expect((await b.confirmPrivateReview(p)).status).toBe("uncertain");
    expect(memory).toEqual(original);
    expect(b.privateStatus().stopped).toBe(true);
    expect(sets).toHaveLength(2);
});

it("an otherwise valid file cannot establish recovery without this session's requested download", async () => {
    const { b, profile, sets } = await setup();
    await b.connect();
    await b.readCurrentRemaps();
    const text = await b.exportSnapshot();
    await expect(
        b.preparePrivateReview("apply", "mac", profile, text),
    ).rejects.toThrow("backup");
    expect(() => b.markPrivateDownloadIssued("different")).toThrow("backup");
    b.markPrivateDownloadIssued(text);
    const { createSnapshot, serializeSnapshot } =
        await import("@nuphy-legacy/core");
    const parsed = JSON.parse(text);
    parsed.win[250] ^= 0x10;
    parsed.win[250] >>>= 0;
    const other = await serializeSnapshot(
        await createSnapshot(parsed.win, parsed.mac),
    );
    await expect(
        b.preparePrivateReview("apply", "mac", profile, other),
    ).rejects.toThrow("backup");
    expect(sets.length).toBe(0);
});

it("rereads both maps even to prepare Restore, refusing changed other map, with no second SET", async () => {
    const { b, profile, sets, backup, review, memory } = await setup();
    expect((await b.confirmPrivateReview(await review())).status).toBe(
        "matched",
    );
    memory.win[248] = 7;
    await expect(
        b.preparePrivateReview("restore", "mac", profile, backup),
    ).rejects.toThrow("conflict");
    expect(sets).toHaveLength(1);
});

it("a timed-out open keeps its reservation even while opened is false; the late result performs only cleanup", async () => {
    const { b, d, review, sets, gets } = await setup();
    const plan = await review();
    const pending = gate<void>();
    d.open.mockImplementationOnce(async () => {
        await pending.promise;
        d.opened = true;
    });
    vi.useFakeTimers();
    const response = b.confirmPrivateReview(plan);
    await vi.advanceTimersByTimeAsync(6100);
    expect(await response).toEqual({
        status: "not-attempted",
        code: "timeout",
    });
    expect((await b.diagnoseReads(new AbortController().signal)).error).toBe(
        "busy",
    );
    await expect(b.readCurrentRemaps()).rejects.toThrow("busy");
    pending.release();
    await vi.waitFor(() => expect(d.close).toHaveBeenCalledTimes(2));
    expect(sets).toHaveLength(0);
    expect(gets).toHaveLength(2);
});

it("observation limit: external edits after final sample cannot be distinguished from retained matching bytes", async () => {
    const { b, d, review, memory, sets } = await setup();
    const p = await review();
    d.onGet = (n, sampled) => {
        if (n === 8) memory.win[250] = 0;
        return sampled;
    };
    expect(await b.confirmPrivateReview(p)).toEqual({
        status: "matched",
        code: "matched",
    });
    expect(memory.win[250]).not.toBe(p.intended.win[250]);
    expect(sets).toHaveLength(1);
});

it("one origin-wide non-queued lock covers private reads, diagnostics and full mutation", async () => {
    const { b, locks, review, sets, gets } = await setup();
    const plan = await review();
    const name = locks.request.mock.calls[0]![0];
    await locks.request(
        name,
        { mode: "exclusive", ifAvailable: true },
        async () => {
            expect(
                (await b.diagnoseReads(new AbortController().signal)).error,
            ).toBe("busy");
            await expect(b.readCurrentRemaps()).rejects.toThrow("busy");
            const fresh = await review();
            expect(await b.confirmPrivateReview(fresh)).toEqual({
                status: "not-attempted",
                code: "busy",
            });
            return null;
        },
    );
    expect((await b.confirmPrivateReview(plan)).code).toBe("stale");
    expect(sets).toHaveLength(0);
    expect(gets.length).toBe(2);
    expect(new Set(locks.request.mock.calls.map((c) => c[0])).size).toBe(1);
});
it("no configuration or read access when cross-tab lock API is missing", async () => {
    const { b, review, sets, gets } = await setup();
    const plan = await review();
    vi.stubGlobal("navigator", { hid: {} });
    expect(await b.confirmPrivateReview(plan)).toEqual({
        status: "not-attempted",
        code: "lock-unavailable",
    });
    await expect(b.readCurrentRemaps()).rejects.toThrow("lock-unavailable");
    expect(sets.length).toBe(0);
    expect(gets.length).toBe(2);
});

it("accepts fresh WebHID collection objects and rechecks later changes", async () => {
    const { b, d, sets } = await setup();
    const original = d.collections;
    Object.defineProperty(d, "collections", {
        get: () => structuredClone(original),
    });
    await b.connect();
    await b.readCurrentRemaps();
    original[0]!.featureReports[1]!.items[0]!.reportCount = 1024;
    await expect(b.readCurrentRemaps()).rejects.toThrow("hid-size-6");
    expect(sets).toHaveLength(0);
});

it("reads split Air75 reports and blocks later duplicate IDs", async () => {
    const { b, d, sets } = await setup();
    const c = d.collections[0]!;
    const roots = c.featureReports.map((report) => ({
        ...c,
        featureReports: [report],
    }));
    Object.defineProperty(d, "collections", {
        get: () => structuredClone(roots),
    });
    await b.connect();
    await b.readCurrentRemaps();
    roots.push(roots[0]!);
    await expect(b.readCurrentRemaps()).rejects.toThrow("hid-shared-5");
    expect(sets).toHaveLength(0);
});

// 14F13. Independent post-cycle fixture. No product codec or captured profiles.
async function staticSetup(index = 0) {
    storageFixture();
    const f = await setup();
    const { b, d } = f;
    vi.stubGlobal("document", { visibilityState: "visible" });
    const vendor = d.collections[0]!;
    d.collections = vendor.featureReports.map((r) => ({
        ...vendor,
        type: 1,
        featureReports: [r],
    }));
    const keyboard = {
        ...d,
        collections: [{ usagePage: 1, usage: 6, type: 1, featureReports: [] }],
    };
    const devices = [d, keyboard];
    Object.assign(navigator.hid, { getDevices: async () => devices });
    const profile = Uint8Array.from(
        { length: 262 },
        (_, i) => (i * 13 + 17) % 256,
    );
    profile.set([6, 131, 182]);
    for (const i of [14, 137]) profile.set([90, 165, 3, 3], i);
    Object.assign(profile, {
        8: 0,
        21: 9,
        38: 5,
        54: index,
        55: 4,
        144: 12,
        161: 0,
    });
    const palette = Uint8Array.from(
        { length: 1032 },
        (_, i) => (i * 11 + 5) % 256,
    );
    palette.set([6, 136, 0]);
    for (const i of [29, 197, 260]) palette.set([255, 0, 0, 255, 255, 0], i);
    palette.set([0, 128, 255], 200);
    const writes: Uint8Array[] = [],
        queries: number[] = [];
    const send = d.sendFeatureReport.getMockImplementation()!,
        get = d.receiveFeatureReport.getMockImplementation()!;
    const hooks = { after: null as null | (() => void | Promise<void>) };
    let pending: Uint8Array | undefined;
    d.sendFeatureReport.mockImplementation(async (id, p) => {
        if (id === 5 && p[0] === 132) return send(id, p);
        if (id === 5) {
            expect([...p]).toEqual(
                p[0] === 131 ? [131, 182, 0, 0, 0] : [136, 184, 0, 0, 0],
            );
            queries.push(p[0]!);
            pending = p[0] === 131 ? profile : palette;
            return;
        }
        writes.push(Uint8Array.of(id, ...p));
        expect(id).toBe(6);
        expect(p.length).toBe(1031);
        if (p[0] === 3) profile.set(p.slice(7, 261), 8);
        else if (p[0] === 8) palette.set(p.slice(7), 8);
        else throw Error("unexpected write");
        await hooks.after?.();
    });
    d.receiveFeatureReport.mockImplementation(async (id) => {
        if (!pending) return get(id);
        const bytes = pending;
        pending = undefined;
        const v = new Uint8Array(1060).fill(243);
        v.set(bytes, 13);
        return new DataView(v.buffer, 13, bytes.length);
    });
    return {
        ...f,
        profileBytes: profile,
        palette,
        writes,
        queries,
        hooks,
        devices,
    };
}
it("selects the edited second preset only, verifies live bytes, both maps and clean closure", async () => {
    const { b, d, writes, queries, profileBytes, palette, gets } =
        await staticSetup();
    expect("prepareRgb" in b || "confirmRgb" in b).toBe(false);
    expect(queries).toEqual([]);
    expect(await b.readStatic()).toEqual({
        status: "matched",
        live: { index: 0, stored: "#0080FF" },
    });
    expect(d.opened).toBe(false);
    expect(() => b.prepareStatic("red", "#0080FF")).toThrow();
    expect(() => b.prepareStatic("apply", "#ff0000")).toThrow();
    const plan = b.prepareStatic("apply", "#0080FF");
    const host = new Uint8Array(1032);
    host.set([6, 3, 182]);
    host.set(profileBytes.slice(8), 8);
    host[54] = 1;
    const original = palette.slice();
    expect((await b.confirmStatic({ ...plan })).status).toBe("not-attempted");
    const job = b.confirmStatic(plan);
    expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
    expect(await job).toEqual({
        status: "matched",
        live: { index: 1, stored: "#0080FF" },
    });
    expect(writes).toEqual([host]);
    expect(palette).toEqual(original);
    expect(queries).toEqual([131, 136, 131, 136, 131, 136]);
    expect(gets).toEqual([
        "win",
        "mac",
        "win",
        "mac",
        "win",
        "mac",
        "win",
        "mac",
    ]);
    expect(d.opened).toBe(false);
    expect(() => b.prepareStatic("apply", "#0080FF")).toThrow();
});
it.each([0, 1])(
    "verifies every full report in order from position %s using the reselected backup",
    async (index) => {
        const { b, writes, queries, profileBytes, palette } =
            await staticSetup(index);
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#3480CD");
        expect(plan.steps[index]!.diff).toBe("[200] 00 → 34 · [202] FF → CD");
        expect(() => b.paletteCopy({ ...plan })).toThrow();
        const copy = b.paletteCopy(plan);
        expect(new Uint8Array(await copy.arrayBuffer())).toEqual(palette);
        expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
        await b.checkPaletteCopy(plan, new File([copy], "original"));
        const host = palette.slice();
        host.set([6, 8, 184, 0, 64, 0, 0, 0]);
        host.set([52, 128, 205], 200);
        const red = new Uint8Array(1032);
        red.set([6, 3, 182]);
        red.set(profileBytes.slice(8), 8);
        red[54] = 0;
        const select = red.slice();
        select[54] = 1;
        expect(
            Object.isFrozen(plan) &&
                Object.isFrozen(plan.steps) &&
                plan.steps.every(Object.isFrozen),
        ).toBe(true);
        const original = profileBytes.slice();
        original[54] = 1;
        expect(await b.confirmStatic(plan)).toEqual({
            status: "matched",
            live: { index: 1, stored: "#3480CD" },
        });
        expect(writes).toEqual(index ? [red, host, select] : [host, select]);
        expect(profileBytes).toEqual(original);
        expect(queries).toEqual([
            131,
            136,
            131,
            136,
            ...(index ? [131, 136] : []),
            136,
            131,
            131,
            136,
        ]);
        expect(() => b.prepareStatic("apply", "#3480CD")).toThrow();
    },
);
it.each([2, 3, 4, 5, 6, 7, 8, 255])(
    "no transfer for other positions %s",
    async (i) => {
        const { b, writes } = await staticSetup(i);
        expect((await b.readStatic()).status).toBe(
            i < 8 ? "matched" : "uncertain",
        );
        for (const kind of ["red", "apply", "select", "save", 12] as const)
            expect(() => b.prepareStatic(kind as "apply", "#FF11AA")).toThrow();
        expect(writes).toEqual([]);
    },
);
it("refuses damaged evidence, stale file settlement, and cancelled reviews", async () => {
    const { b, writes, palette } = await staticSetup();
    await b.readStatic();
    const save = () => b.prepareStatic("apply", "#FF1122");
    const first = save();
    b.paletteCopy(first);
    const bad = palette.slice();
    bad[1031] ^= 1;
    await expect(
        b.checkPaletteCopy(first, new File([bad], "copy")),
    ).rejects.toThrow();
    const plan = save(),
        copy = b.paletteCopy(plan);
    const pending = b.checkPaletteCopy(plan, new File([copy], "copy"));
    b.discardRgbReview();
    await expect(pending).rejects.toThrow();
    const next = b.prepareStatic("apply", "#0080FF");
    b.invalidatePrivateReview();
    for (const old of [first, plan, next])
        expect((await b.confirmStatic(old)).status).toBe("not-attempted");
    expect(writes).toHaveLength(0);
});
it.each(["map", "profile", "palette", "handle", "ambiguous", "hidden"])(
    "blocks stale %s before a settings send",
    async (change) => {
        const { b, writes, memory, devices, d, palette, profileBytes } =
            await staticSetup();
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#0080FF");
        if (change === "map") memory.mac[250] ^= 1;
        if (change === "palette") palette[1031] ^= 1;
        if (change === "profile") profileBytes[9] ^= 1;
        if (change === "handle") devices.shift();
        if (change === "ambiguous") devices.push({ ...d });
        if (change === "hidden")
            vi.stubGlobal("document", { visibilityState: "hidden" });
        expect((await b.confirmStatic(plan)).status).not.toBe("matched");
        expect(writes).toHaveLength(0);
    },
);
it.each(["win", "mac", "profile", "palette", "disconnect", "close"])(
    "latched uncertainty after %s discrepancy",
    async (change) => {
        const { b, writes, memory, d, hooks, palette, profileBytes, review } =
            await staticSetup();
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#0080FF");
        hooks.after = () => {
            if (change === "win" || change === "mac") memory[change][250] ^= 1;
            if (change === "profile") profileBytes[261] ^= 1;
            if (change === "palette") palette[7] ^= 1;
            if (change === "disconnect")
                b.disconnect(d as unknown as HIDDevice);
            if (change === "close")
                d.close.mockRejectedValueOnce(Error("close"));
        };
        expect((await b.confirmStatic(plan)).status).toBe("uncertain");
        expect(b.privateStatus().stopped).toBe(true);
        await expect(review()).rejects.toThrow("stopped");
        expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
        expect(writes).toHaveLength(1);
    },
);
it.each([1, 2, 3])(
    "times out at step %s without releasing a pending SET or continuing after it settles",
    async (step) => {
        const { b, d, writes, hooks, queries } = await staticSetup(1);
        storageFixture();
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#FFFF00"),
            hold = gate<void>(),
            started = gate<void>();
        await b.saveLocalPalette(plan);
        hooks.after = () => {
            if (writes.length !== step) return;
            started.release();
            return hold.promise;
        };
        const real = globalThis.setTimeout;
        let expire: () => void = () => {};
        const spy = vi.spyOn(globalThis, "setTimeout").mockImplementation(((
            cb: () => void,
            ms: number,
        ) => {
            if (ms === 6000) expire = cb;
            return real(cb, ms);
        }) as typeof globalThis.setTimeout);
        try {
            const pending = b.confirmStatic(plan);
            await started.promise;
            expire();
            expect(await pending).toMatchObject({
                status: "uncertain",
                verified: step - 1,
                dispatched: step,
            });
            expect(d.opened).toBe(true);
            expect(b.privateStatus().stopped).toBe(true);
            hold.release();
            await vi.waitFor(() => expect(d.opened).toBe(false));
            expect(writes).toHaveLength(step);
            expect(queries).toEqual(
                [131, 136, 131, 136, 131, 136, 136, 131].slice(0, 2 + step * 2),
            );
        } finally {
            spy.mockRestore();
            hold.release();
        }
    },
);

// 14F14 · 2026-12-23
function storageFixture() {
    const data = new Map<string, string>();
    const store = {
        get length() {
            return data.size;
        },
        key: (i: number) => [...data.keys()][i],
        getItem: vi.fn((k: string) => data.get(k) ?? null),
        setItem: vi.fn((k: string, v: string) => data.set(k, v)),
        removeItem: (k: string) => data.delete(k),
    };
    vi.stubGlobal("localStorage", store);
    return { data, store };
}
it("selects original red once from live orange and leaves both maps and the entire palette intact", async () => {
    const { b, writes, profileBytes, palette, d, gets } = await staticSetup(1);
    palette.set([255, 128, 0], 200);
    expect(await b.readStatic()).toEqual({
        status: "matched",
        live: { index: 1, stored: "#FF8000" },
    });
    const plan = b.prepareStatic("red", "#AAFFFF");
    expect(plan.steps).toEqual([{ kind: "red", diff: "[54] 01 → 00" }]);
    const expected = new Uint8Array(1032);
    expected.set([6, 3, 182]);
    expected.set(profileBytes.slice(8), 8);
    expected[54] = 0;
    const saved = palette.slice();
    expect(await b.confirmStatic(plan)).toEqual({
        status: "matched",
        live: { index: 0, stored: "#FF8000" },
    });
    expect(writes).toEqual([expected]);
    expect(palette).toEqual(saved);
    expect(gets).toEqual(Array(4).fill(["win", "mac"]).flat());
    expect(d.opened).toBe(false);
    expect(() => b.prepareStatic("red", "#AAFFFF")).toThrow();
});
it("uses a separate byte-verified local image for each plan, keeps the original and never saves approval", async () => {
    const { b, writes, palette, locks, gets, d } = await staticSetup(1);
    const { data, store } = storageFixture();
    await b.readStatic();
    for (const draft of ["#FF0000", "#000000"]) {
        const before = palette.slice();
        const plan = b.prepareStatic("apply", draft);
        expect(plan.steps.map((x) => x.kind)).toEqual([
            "red",
            "save",
            "select",
        ]);
        expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
        await b.saveLocalPalette(plan);
        const key = [...data.keys()].at(-1)!;
        expect(
            new Uint8Array(await (await b.exportPalette(key)).arrayBuffer()),
        ).toEqual(before);
        expect(() => b.removePalette(key)).toThrow();
        await expect(b.saveLocalPalette(plan)).rejects.toThrow();
        const count = locks.request.mock.calls.length;
        const run = b.confirmStatic(plan);
        await expect(b.readCurrentRemaps()).rejects.toThrow("busy");
        expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
        expect(await run).toEqual({
            status: "matched",
            live: { index: 1, stored: draft },
        });
        expect(locks.request.mock.calls.length).toBe(count + 1);
        expect(d.opened).toBe(false);
    }
    expect(
        [...data.keys()].filter((k) => k.startsWith("nuphy-legacy.palette.")),
    ).toHaveLength(2);
    expect(
        store.setItem.mock.calls.filter(([key]) =>
            key.startsWith("nuphy-legacy.palette."),
        ),
    ).toHaveLength(2);
    const key = b.paletteBackups()[0]!.key;
    const original = new Uint8Array(
        await (await b.exportPalette(key)).arrayBuffer(),
    );
    expect(original.slice(197, 203)).toEqual(
        Uint8Array.of(255, 0, 0, 0, 128, 255),
    );
    expect(palette.slice(197, 203)).toEqual(Uint8Array.of(255, 0, 0, 0, 0, 0));
    b.removePalette(key);
    expect(b.paletteBackups()).toHaveLength(1);
    expect(() => b.removePalette("unrelated")).toThrow();
    expect(writes.map((x) => x[1])).toEqual([3, 8, 3, 3, 8, 3]);
    expect(gets).toEqual(Array(10).fill(["win", "mac"]).flat());
});
it.each(["quota", "altered", "removed", "collision"])(
    "no first red send on %s backup",
    async (fault) => {
        const { b, writes, queries } = await staticSetup(1);
        const { store, data } = storageFixture();
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#00FF00");
        if (fault === "quota")
            store.setItem.mockImplementation(() => {
                throw Error("quota");
            });
        if (fault === "collision") store.getItem.mockReturnValue("original");
        if (fault === "altered")
            store.setItem.mockImplementation((k, v) =>
                data.set(k, v.slice(0, -4) + "AAAA"),
            );
        if (fault === "removed") {
            await b.saveLocalPalette(plan);
            data.clear();
        } else await expect(b.saveLocalPalette(plan)).rejects.toThrow();
        if (fault === "collision") expect(store.setItem).not.toHaveBeenCalled();
        expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
        expect(writes).toEqual([]);
        expect(queries).toHaveLength(2);
    },
);
it("consumes a local review on reread and session change", async () => {
    const { b, writes } = await staticSetup(1);
    storageFixture();
    await b.readStatic();
    const plan = b.prepareStatic("apply", "#FFAABB");
    await b.saveLocalPalette(plan);
    await b.readStatic();
    expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
    const next = b.prepareStatic("red", "#0080FF");
    await b.connect();
    expect((await b.confirmStatic(next)).status).toBe("not-attempted");
    expect(writes).toEqual([]);
});
for (const step of [1, 2, 3]) {
    it.each([
        "throw",
        "cancel",
        "profile",
        "palette",
        "win",
        "mac",
        "drop",
        "disconnect",
    ])(
        "stops at step " +
            step +
            " on %s and records progress without continuation",
        async (fault) => {
            const {
                b,
                writes,
                hooks,
                profileBytes,
                palette,
                memory,
                d,
                review,
            } = await staticSetup(1);
            storageFixture();
            await b.readStatic();
            const plan = b.prepareStatic("apply", "#FFFFFF");
            await b.saveLocalPalette(plan);
            hooks.after = () => {
                if (writes.length !== step) return;
                if (fault === "throw") throw Error("rejected");
                if (fault === "cancel") b.discardRgbReview();
                if (fault === "disconnect")
                    b.disconnect(d as unknown as HIDDevice);
                if (fault === "profile") profileBytes[261] ^= 1;
                if (fault === "palette") palette[1031] ^= 1;
                if (fault === "win" || fault === "mac") memory[fault][251] ^= 1;
                if (fault === "drop") {
                    if (step === 2) palette.set([0, 128, 255], 200);
                    else profileBytes[54] = step === 1 ? 1 : 0;
                }
            };
            expect(await b.confirmStatic(plan)).toMatchObject({
                status: "uncertain",
                verified: step - 1,
                dispatched: step,
            });
            expect(b.privateStatus().stopped).toBe(true);
            expect(d.opened).toBe(false);
            expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
            await expect(review()).rejects.toThrow("stopped");
            expect(writes).toHaveLength(step);
        },
    );
}
it("reports all verified steps but blocks mutation on close failure", async () => {
    const { b, d, writes } = await staticSetup(1);
    await b.readStatic();
    const plan = b.prepareStatic("red", "#0080FF");
    d.close.mockRejectedValueOnce(Error("close"));
    expect(await b.confirmStatic(plan)).toEqual({
        status: "uncertain",
        stage: "close",
        verified: 1,
        dispatched: 1,
    });
    expect(writes).toHaveLength(1);
    expect(b.privateStatus().stopped).toBe(true);
});
it.each(["red", "effect", "signature", "flag", "release", "report"])(
    "refuses a changed 14F13 fingerprint (%s)",
    async (field) => {
        const { b, d, profileBytes, palette, writes } = await staticSetup(1);
        if (field === "red") palette[197] ^= 1;
        if (field === "effect") profileBytes[144] ^= 1;
        if (field === "signature") profileBytes[137] ^= 1;
        if (field === "flag") profileBytes[8] = 1;
        if (field === "release") Object.assign(d, { bcdDevice: 0x0119 });
        if (field === "report")
            d.collections[0]!.featureReports[0]!.items[0]!.reportCount = 12;
        expect((await b.readStatic()).status).not.toBe("matched");
        expect(() => b.prepareStatic("red", "#0080FF")).toThrow();
        expect(writes).toEqual([]);
    },
);

// 14F14A · 2026-12-23
it("ignores malformed HEX only for independent original red", async () => {
    const { b, writes, palette, memory } = await staticSetup(1);
    const maps = structuredClone(memory);
    const original = palette.slice();
    await b.readStatic();
    expect(() => b.prepareStatic("apply", "#xyz")).toThrow();
    const plan = b.prepareStatic("red", "#xyz");
    expect(plan).toMatchObject({
        draft: "#FF0000",
        replace: false,
        steps: [{ kind: "red" }],
    });
    expect(writes).toEqual([]);
    expect((await b.confirmStatic(plan)).status).toBe("matched");
    expect(writes.map((w) => [w[1], w[54]])).toEqual([[3, 0]]);
    expect(palette).toEqual(original);
    expect(memory).toEqual(maps);
});

it.each([
    "interior",
    "digest",
    "absent",
    "truncated",
    "legacy",
    "deleted during export",
])(
    "blocks %s backup export without repair or settings traffic",
    async (fault) => {
        const { b, writes, palette } = await staticSetup();
        const { data, store } = storageFixture();
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#FF8000");
        await b.saveLocalPalette(plan);
        let key = b.paletteBackups()[0]!.key;
        const record = data.get(key)!;
        const { createHash } = await import("node:crypto");
        const hash = createHash("sha256").update(palette).digest("hex");
        expect(record).toBe(
            hash + ":" + Buffer.from(palette).toString("base64"),
        );
        const altered = palette.slice();
        altered[998] ^= 1;
        if (fault === "interior")
            data.set(key, hash + ":" + Buffer.from(altered).toString("base64"));
        if (fault === "digest")
            data.set(key, "0".repeat(64) + record.slice(64));
        if (fault === "absent") data.set(key, record.slice(65));
        if (fault === "truncated") data.set(key, record.slice(0, -1));
        if (fault === "legacy") {
            data.delete(key);
            key = key.replace(".v2.", ".v1.");
            data.set(key, record.slice(65));
            expect(b.paletteBackups()[0]).toMatchObject({ key, legacy: true });
        }
        const pending = b.exportPalette(key);
        if (fault === "deleted during export") data.delete(key);
        const before = new Map(data);
        await expect(pending).rejects.toThrow("backup");
        expect(data).toEqual(before);
        expect(store.setItem).toHaveBeenCalledTimes(1);
        expect(await b.confirmStatic(plan)).toMatchObject({
            status: "not-attempted",
            stage: "backup",
            dispatched: 0,
        });
        expect(writes).toEqual([]);
    },
);

it("cannot revive a cancelled review while hashing a local copy", async () => {
    const { b, writes } = await staticSetup();
    const { data } = storageFixture();
    await b.readStatic();
    const plan = b.prepareStatic("apply", "#FF8000");
    const saving = b.saveLocalPalette(plan);
    b.discardRgbReview();
    await expect(saving).rejects.toThrow("stale");
    expect(data.size).toBe(0);
    expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
    expect(writes).toEqual([]);
});

it.each([0, 1, 2])(
    "stops before the next dispatch with %s fully verified steps",
    async (count) => {
        const { b, writes, memory, profileBytes, palette, d } =
            await staticSetup(1);
        storageFixture();
        const maps = structuredClone(memory);
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#FF8000");
        await b.saveLocalPalette(plan);
        // Fail the next envelope check in the synchronous gap after verification.
        const codec = await import("@nuphy-legacy/core/private-static");
        const original = codec.prepareTransfer;
        const spy = vi
            .spyOn(codec, "prepareTransfer")
            .mockImplementation((...args) => {
                if (args[3] === count) throw Error("envelope");
                return original(...args);
            });
        try {
            expect(await b.confirmStatic(plan)).toEqual({
                status: "uncertain",
                stage: "envelope",
                verified: count,
                dispatched: count,
            });
            expect(b.privateStatus().stopped).toBe(true);
            expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
            expect((await b.readStatic()).status).toBe("not-attempted");
            await expect(b.connect()).rejects.toThrow("stopped");
            expect(writes.map((w) => w[1])).toEqual([3, 8].slice(0, count));
            expect(profileBytes[54]).toBe(count ? 0 : 1);
            expect([...palette.slice(200, 203)]).toEqual(
                count === 2 ? [255, 128, 0] : [0, 128, 255],
            );
            expect(memory).toEqual(maps);
            expect(d.opened).toBe(false);
        } finally {
            spy.mockRestore();
        }
    },
);

// 14F14C. The bridge starts the journal only on explicit confirmation.
it.each(["ok", "quota", "close", "map", "interrupt"])(
    "receipt checkpoints and terminal evidence on %s",
    async (fault) => {
        const { b, d, hooks, writes, gets, queries, memory } =
            await staticSetup(1);
        const { store } = storageFixture();
        const { lastReceipt } = await import("../src/privateReceipt.js");
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#FF8000");
        await b.saveLocalPalette(plan);
        if (fault === "quota")
            store.setItem.mockImplementation(() => {
                throw Error("full");
            });
        if (fault === "close") d.close.mockRejectedValueOnce(Error("close"));
        const checkpoints: unknown[] = [];
        hooks.after = () => {
            checkpoints.push(structuredClone(lastReceipt().receipt));
            if (writes.length === 2) {
                if (fault === "map") memory.win[251] ^= 1;
                if (fault === "interrupt") {
                    b.invalidatePrivateReview();
                }
            }
        };
        const result = await b.confirmStatic(plan);
        if (fault === "quota") {
            expect(result).toMatchObject({
                status: "not-attempted",
                stage: "receipt-start",
                dispatched: 0,
                verified: 0,
            });
            expect(writes).toHaveLength(0);
            expect(lastReceipt()).toMatchObject({
                error: "unsaved",
                receipt: {
                    outcome: "not-attempted",
                    dispatched: 0,
                    verified: 0,
                },
            });
            expect(b.privateStatus().stopped).toBe(true);
            return;
        }
        const partial = ["map", "interrupt"].includes(fault);
        const total = partial ? 2 : 3;
        expect(checkpoints).toHaveLength(total);
        checkpoints.forEach((r, i) =>
            expect(r).toMatchObject({
                outcome: "incomplete",
                stage: "armed",
                dispatched: i,
                verified: i,
                verifiedChanges: plan.steps.slice(0, i),
            }),
        );
        const traffic = [writes.length, gets.length, queries.length];
        expect(lastReceipt().error).toBeUndefined();
        expect(lastReceipt().receipt).toMatchObject({
            requested: "#FF8000",
            planned: 3,
            dispatched: total,
            verified: partial ? 1 : 3,
            verifiedChanges: plan.steps.slice(0, partial ? 1 : 3),
            interrupted: fault === "interrupt",
            outcome: partial || fault === "close" ? "uncertain" : "matched",
            closure: partial || fault === "close" ? "unconfirmed" : "closed",
            layouts: partial
                ? [
                      "matched",
                      "matched",
                      fault === "map" ? "mismatch" : "unconfirmed",
                  ]
                : Array(4).fill("matched"),
        });
        vi.resetModules();
        const restored = (
            await import("../src/privateReceipt.js")
        ).lastReceipt();
        expect(restored).toEqual(lastReceipt());
        expect([writes.length, gets.length, queries.length]).toEqual(traffic);
    },
);
it("does not infer success from the final verified checkpoint, invalid data or unavailable storage", async () => {
    const { b } = await staticSetup(1);
    const { data, store } = storageFixture();
    const { receiptSlot, beginReceipt, lastReceipt } =
        await import("../src/privateReceipt.js");
    await b.readStatic();
    const log = beginReceipt(b.prepareStatic("red", ""));
    expect(log.start()).toBe(true);
    log.progress("maps-match", 0, 0);
    log.progress("armed", 0, 0);
    log.progress("sent", 1, 0);
    log.progress("maps-match", 1, 0);
    log.progress("verified", 1, 1);
    vi.resetModules();
    const fresh = await import("../src/privateReceipt.js");
    expect(fresh.lastReceipt().receipt).toMatchObject({
        outcome: "incomplete",
        verified: 1,
        closure: "unconfirmed",
    });
    const receiptKey = [...data.keys()].find(receiptSlot)!;
    const raw = data.get(receiptKey)!;
    for (const bad of [
        "{",
        "null",
        raw.replace("incomplete", "matched"),
        raw.replace('version\\":1', 'version\\":2'),
    ]) {
        data.set(receiptKey, bad);
        expect(lastReceipt()).toEqual({ error: "invalid" });
    }
    store.getItem.mockImplementation(() => {
        throw Error("denied");
    });
    expect(lastReceipt()).toEqual({ error: "unavailable" });
});

// 14F14C · Fault injection at the storage boundary, without real HID.
it.each([
    "wall",
    "monotonic",
    "final-guard",
    "cancel",
    "hide",
    "lost",
    "throw",
    "rejected",
    "pending",
])(
    "14F14C stops before dispatch 2 on %s during receipt persistence",
    async (fault) => {
        const { b, writes, d } = await staticSetup(1);
        const { store, data } = storageFixture();
        const receipt = await import("../src/privateReceipt.js");
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#FF8000");
        await b.saveLocalPalette(plan);
        const hold = gate<void>();
        const wall = Date.now(),
            mono = performance.now();
        const time = vi.spyOn(Date, "now").mockReturnValue(wall);
        const perf = vi.spyOn(performance, "now").mockReturnValue(mono);
        let hit = false;
        const set = store.setItem.getMockImplementation()!;
        store.setItem.mockImplementation((key, value) => {
            if (receipt.receiptSlot(key) && !hit) {
                const r = JSON.parse(JSON.parse(value).body);
                if (r.stage === "armed" && writes.length === 1) {
                    hit = true;
                    if (fault === "wall") time.mockReturnValue(wall + 7000);
                    if (fault === "final-guard") {
                        // The final descriptor/session checks consume the last millisecond.
                        let open = d.opened;
                        Object.defineProperty(d, "opened", {
                            get() {
                                time.mockReturnValue(wall + 6000);
                                return open;
                            },
                            set(value: boolean) {
                                open = value;
                            },
                        });
                    }
                    if (fault === "monotonic")
                        perf.mockReturnValue(mono + 6000);
                    if (fault === "cancel") b.invalidatePrivateReview();
                    if (fault === "hide")
                        vi.stubGlobal("document", {
                            visibilityState: "hidden",
                        });
                    if (fault === "lost")
                        b.disconnect(d as unknown as HIDDevice);
                    if (fault === "throw") throw Error("quota");
                    if (fault === "rejected")
                        return Promise.reject(Error("storage")) as never;
                    if (fault === "pending") return hold.promise as never;
                }
            }
            return set(key, value);
        });
        try {
            const result = await b.confirmStatic(plan);

            expect(hit).toBe(true);
            expect(result).toMatchObject({
                status: "uncertain",
                verified: 1,
                dispatched: 1,
            });
            expect(receipt.lastReceipt().receipt).toMatchObject({
                outcome: "uncertain",
                planned: 3,
                dispatched: 1,
                verified: 1,
                verifiedChanges: plan.steps.slice(0, 1),
            });
            expect(b.privateStatus().stopped).toBe(true);
            expect(d.opened).toBe(false);
            expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
            const before = new Map(data);
            hold.release();
            await Promise.resolve();
            expect(data).toEqual(before);
            expect(writes.map((w) => w[1])).toEqual([3]);
        } finally {
            time.mockRestore();
            perf.mockRestore();
            hold.release();
        }
    },
);

// Audit controls, actual elapsed time.
it.each(["normal", "before-second", "verified-one", "mid-quota"])(
    "14F14C elapsed audit %s",
    async (fault) => {
        const { b, writes, palette, hooks } = await staticSetup(1);
        palette.set([255, 128, 0], 200);
        const { store } = storageFixture();
        const { receiptSlot } = await import("../src/privateReceipt.js");
        await b.readStatic();
        const plan = b.prepareStatic("apply", "#0080FF");
        const file = b.paletteCopy(plan);
        await b.checkPaletteCopy(plan, new File([file], "original"));
        const times: number[] = [];
        const original = store.setItem.getMockImplementation()!;
        let paused = false;
        store.setItem.mockImplementation((k, v) => {
            if (receiptSlot(k)) {
                const r = JSON.parse(JSON.parse(v).body);
                if (fault === "mid-quota" && r.stage !== "start")
                    throw Error("quota");
                if (
                    !paused &&
                    ((fault === "before-second" &&
                        r.stage === "armed" &&
                        writes.length === 1) ||
                        (fault === "verified-one" &&
                            r.stage === "verified" &&
                            r.verified === 1))
                ) {
                    paused = true;
                    Atomics.wait(
                        new Int32Array(new SharedArrayBuffer(4)),
                        0,
                        0,
                        6100,
                    );
                }
            }
            return original(k, v);
        });
        const start = performance.now();
        hooks.after = () => {
            times.push(Math.round(performance.now() - start));
        };
        const result = await b.confirmStatic(plan);

        console.log(
            JSON.stringify({
                fault,
                paused,
                times,
                commands: writes.map((w) => w[1]),
                result,
            }),
        );
        if (fault === "normal") {
            expect(result.status).toBe("matched");
            expect(writes.map((w) => w[1])).toEqual([3, 8, 3]);
        } else if (fault === "mid-quota") {
            expect(result).toMatchObject({
                status: "not-attempted",
                dispatched: 0,
                verified: 0,
            });
            expect(writes).toHaveLength(0);
        } else {
            expect(paused).toBe(true);
            expect(result).toMatchObject({
                status: "uncertain",
                verified: 1,
                dispatched: 1,
            });
            expect(writes.map((w) => w[1])).toEqual([3]);
        }
        expect(times.every((t) => t < 6000)).toBe(true);
    },
    12000,
);

it.each(["initial", "readback", "verified", "final", "interrupted"])(
    "14F14C prior success and fresh module after %s failure",
    async (fault) => {
        const { b, writes, hooks, queries, d } = await staticSetup(1);
        const { data, store } = storageFixture();
        const { lastReceipt, receiptSlot } =
            await import("../src/privateReceipt.js");
        await b.readStatic();
        const first = b.prepareStatic("red", "");
        expect((await b.confirmStatic(first)).status).toBe("matched");
        const original = lastReceipt().receipt!;
        expect(original).toMatchObject({
            outcome: "matched",
            requested: "#FF0000",
        });
        const plan = b.prepareStatic("apply", "#FF8000");
        await b.saveLocalPalette(plan);
        const before = queries.length,
            opened = d.open.mock.calls.length;
        const set = store.setItem.getMockImplementation()!;
        store.setItem.mockImplementation((key, value) => {
            if (receiptSlot(key)) {
                const r = JSON.parse(JSON.parse(value).body);
                if (
                    fault === "initial" ||
                    (fault === "verified" && r.verified === 1) ||
                    (fault === "final" && r.outcome === "matched")
                )
                    throw Error("storage");
                if (fault === "readback") return data.set(key, value + "!");
            }
            return set(key, value);
        });
        if (fault === "interrupted")
            hooks.after = () => b.invalidatePrivateReview();
        const result = await b.confirmStatic(plan);
        const zero = fault === "initial" || fault === "readback";
        const count = zero ? 0 : fault === "final" ? 2 : 1;
        const verified = fault === "interrupted" ? 0 : count;
        const outcome = zero ? "not-attempted" : "uncertain";
        expect(result).toMatchObject({
            status: outcome,
            dispatched: count,
            verified,
        });
        expect(lastReceipt().receipt).toMatchObject({
            requested: "#FF8000",
            outcome,
            planned: 2,
            dispatched: count,
            verified,
        });
        expect(lastReceipt().receipt?.attempt).not.toBe(original.attempt);
        if (zero) {
            expect(queries.length).toBe(before);
            expect(d.open.mock.calls.length).toBe(opened);
        }
        expect(writes).toHaveLength(1 + count);
        expect(b.privateStatus().stopped).toBe(true);
        vi.resetModules();
        const restarted = (
            await import("../src/privateReceipt.js")
        ).lastReceipt();
        expect(restarted.receipt?.outcome).not.toBe("matched");
        expect(restarted.receipt?.attempt).not.toBe(original.attempt);
        if (fault === "verified" || fault === "interrupted")
            expect(restarted.receipt?.requested).toBe("#FF8000");
        expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
        expect(writes).toHaveLength(1 + count);
    },
);

it("14F14C late storage completion cannot overwrite a newer receipt or revive an expired send", async () => {
    const { b, writes, queries } = await staticSetup(1);
    const { data, store } = storageFixture();
    const { beginReceipt, lastReceipt, receiptSlot } =
        await import("../src/privateReceipt.js");
    await b.readStatic();
    const plan = b.prepareStatic("apply", "#FF8000");
    await b.saveLocalPalette(plan);
    const set = store.setItem.getMockImplementation()!;
    const hold = gate<void>();
    let late: Promise<unknown> | undefined;
    const wall = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(wall);
    try {
        store.setItem.mockImplementation((key, value) => {
            if (
                receiptSlot(key) &&
                JSON.parse(JSON.parse(value).body).stage === "armed" &&
                writes.length === 1
            ) {
                clock.mockReturnValue(wall + 6100);
                late = hold.promise.then(() => data.set(key, value));
                return late as never;
            }
            return set(key, value);
        });
        expect(await b.confirmStatic(plan)).toMatchObject({
            status: "uncertain",
            verified: 1,
            dispatched: 1,
        });
        expect(late).toBeDefined();
        store.setItem.mockImplementation(set);
        const newer = beginReceipt(plan);
        expect(newer.start()).toBe(true);
        expect(newer.finish("not-attempted", "backup")).toBe(true);
        const current = lastReceipt();
        const reads = queries.length;
        hold.release();
        await late;
        vi.resetModules();
        expect(
            (await import("../src/privateReceipt.js")).lastReceipt(),
        ).toEqual(current);
        expect(queries).toHaveLength(reads);
        expect(writes).toHaveLength(1);
    } finally {
        clock.mockRestore();
        hold.release();
    }
});

it("14F14D M1-C preserves the entire RU export after final storage loss and restart", async () => {
    const { b, d, writes, palette } = await staticSetup(1);
    const chooser = vi.mocked(navigator.hid.requestDevice);
    const { store, data } = storageFixture();
    const { receiptSlot } = await import("../src/privateReceipt.js");
    palette.set([255, 128, 0], 200);
    await b.readStatic();
    const plan = b.prepareStatic("apply", "#0080FF");
    const file = b.paletteCopy(plan);
    await b.checkPaletteCopy(plan, new File([file], "original"));
    let offline = false,
        blockedReads = 0,
        blockedCleanup = 0;
    store.setItem.mockImplementation((key, value) => {
        if (offline) throw Error("storage offline");
        data.set(key, value);
        if (
            receiptSlot(key) &&
            JSON.parse(JSON.parse(value).body).outcome === "matched"
        )
            offline = true;
        return data;
    });
    store.getItem.mockImplementation((key) => {
        if (offline) {
            blockedReads++;
            throw Error("storage offline");
        }
        return data.get(key) ?? null;
    });
    store.removeItem = (key) => {
        if (offline) {
            blockedCleanup++;
            throw Error("storage offline");
        }
        return data.delete(key);
    };
    expect(await b.confirmStatic(plan)).toEqual({
        status: "uncertain",
        stage: "receipt",
        dispatched: 3,
        verified: 3,
    });
    expect([blockedReads, blockedCleanup]).toEqual([1, 1]);
    expect(b.privateStatus().stopped).toBe(true);
    const traffic = () =>
        [
            chooser,
            d.open,
            d.sendFeatureReport,
            d.receiveFeatureReport,
            d.close,
        ].map((fn) => fn.mock.calls.length);
    const before = traffic();
    expect((await b.confirmStatic(plan)).status).toBe("not-attempted");
    expect(writes.map((w) => w[1])).toEqual([3, 8, 3]);
    // Exercise the real localized download handler against a minimal document.
    let blob: Blob;
    vi.stubGlobal("window", { localStorage: store });
    vi.stubGlobal("navigator", { language: "ru" });
    vi.stubGlobal("URL", {
        createObjectURL: (v: Blob) => {
            blob = v;
            return "blob:test";
        },
        revokeObjectURL() {},
    });
    vi.stubGlobal("document", {
        querySelector() {},
        createElement: () => ({
            children: [] as HTMLElement[],
            setAttribute() {},
            click() {},
            replaceChildren(...nodes: HTMLElement[]) {
                this.children = nodes;
            },
            append(...nodes: HTMLElement[]) {
                this.children.push(...nodes);
            },
        }),
    });
    const download = async () => {
        const { receiptView } = await import("../src/privateReceiptView.js");
        const { receipt } = receiptView();
        const button = Array.from(
            receipt.children as HTMLCollectionOf<HTMLButtonElement>,
        ).find((e) => e.id === "rgb-receipt-export")!;
        expect(button.textContent).toBe("Экспорт отчёта JSON");
        button.onclick!.call(button, {} as MouseEvent);
        return JSON.parse(await blob.text());
    };
    const live = await download();
    expect(live).toMatchObject({
        historical: true,
        attempt: expect.any(String),
        timestamp: expect.any(String),
        requested: "#0080FF",
        outcome: "uncertain",
        stage: "receipt",
        planned: 3,
        dispatched: 3,
        verified: 3,
        verifiedChanges: plan.steps,
        layouts: Array(4).fill("matched"),
        closure: "closed",
    });
    offline = false;
    vi.resetModules();
    const cold = await download();
    expect(traffic()).toEqual(before);
    console.log(
        JSON.stringify({
            blockedReads,
            blockedCleanup,
            before,
            after: traffic(),
            live,
            cold,
        }),
    );
    expect(cold).toEqual(live);
});

it("15A prepares #FFDD97 afresh after cancellation and verifies only the confirmed attempt", async () => {
    const { b, writes, palette, queries, d } = await staticSetup(1);
    storageFixture();
    const { lastReceipt } = await import("../src/privateReceipt.js");
    palette.set([255, 128, 0], 200);
    const prepare = async () => {
        expect(await b.readStatic()).toMatchObject({ status: "matched" });
        const choice = b.prepareStatic("apply", "#FFDD97");
        await b.saveLocalPalette(choice);
        expect(d.opened).toBe(false);
        expect(writes).toEqual([]);
        expect(lastReceipt().error).toBe("missing");
        return choice;
    };
    const cancelled = await prepare();
    b.discardRgbReview();
    palette[999] = 201;
    const current = await prepare();
    expect(queries).toEqual([131, 136, 131, 136]);
    expect(b.paletteBackups()).toHaveLength(2);
    expect((await b.confirmStatic(cancelled)).status).toBe("not-attempted");
    expect(await b.confirmStatic(current)).toEqual({
        status: "matched",
        live: { index: 1, stored: "#FFDD97" },
    });
    expect(writes.map((w) => w[1])).toEqual([3, 8, 3]);
    expect([...writes[1]!.slice(200, 203)]).toEqual([255, 221, 151]);
    expect(writes[1]![999]).toBe(201);
    expect(lastReceipt().receipt).toMatchObject({
        requested: "#FFDD97",
        planned: 3,
        dispatched: 3,
        verified: 3,
        layouts: Array(4).fill("matched"),
        closure: "closed",
        outcome: "matched",
    });
});

it("15A distinguishes an uncertain preflight from lost receipt acknowledgment in both languages", async () => {
    vi.stubGlobal("document", { querySelector() {} });
    const { uncertainMessage } = await import("../src/privateRgbReview.js");
    const plan = { steps: [{ kind: "select" }] };
    const preflight = uncertainMessage(
        { stage: "profile-before", dispatched: 0, verified: 0 },
        plan,
    );
    const persistence = uncertainMessage(
        { stage: "receipt", dispatched: 1, verified: 1 },
        plan,
    );
    expect(preflight[0]).toContain("No settings write");
    expect(preflight[1]).toContain("Записи настроек не было");
    expect(persistence[0]).toContain("Receipt storage unconfirmed");
    expect(persistence[1]).toContain("Сохранение отчёта не подтверждено");
});
