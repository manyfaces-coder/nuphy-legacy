// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
    AIR75,
    buildKeymapsFromYaml,
    createSnapshot,
    deserializeSnapshot,
    parseAnnotatedHex,
    parseKeymapReport,
    prepareRestore,
    remapsFromKeymap,
    serializeAir75Profile,
    serializeSnapshot,
    verifySnapshot,
    ProtocolError,
} from "../src/index";

function capture(mode: string) {
    return parseAnnotatedHex(
        readFileSync(
            join(__dirname, "../../../util/usb", `Air75_${mode}.annotated.hex`),
            "utf8",
        ),
    );
}

function response(bytes: Uint8Array) {
    // The dumps contain no headers. Only ID 6 is evidence-backed here.
    const report = new Uint8Array(8 + bytes.length);
    report.set([6, 99, 22, 33, 44, 55, 66, 77]);
    report.set(bytes, 8);
    return report;
}

const win = capture("win");
const mac = capture("mac");
const snapshot = () =>
    createSnapshot(
        parseKeymapReport(response(win)),
        parseKeymapReport(response(mac)),
    );

describe("Air75 keymap framing", () => {
    it.each([0, 7, 8, 12, 1030, 1031, 1033, 1036, 2047])(
        "rejects length %i",
        (length) => {
            const data = new Uint8Array(length);
            if (length) data[0] = 6;
            expect(() => parseKeymapReport(data)).toThrow(ProtocolError);
        },
    );
    it.each([0, 1, 5, 7, 255])("rejects report ID %i", (id) => {
        const report = response(win);
        report[0] = id;
        expect(() => parseKeymapReport(report)).toThrow(ProtocolError);
    });
    it("respects view offsets without assuming a GET mode byte", () => {
        const backing = new Uint8Array(1040);
        backing.set(response(mac), 3);
        expect(parseKeymapReport(backing.subarray(3, 1035))).toEqual(
            AIR75.defaultKeymap.mac,
        );
    });
});

describe("version 1 snapshots", () => {
    it("reconstructs both captured byte streams independently of named slots", async () => {
        const original = await snapshot();
        const text = await serializeSnapshot(original);
        const verified = await verifySnapshot(text, original);
        expect(verified).toEqual(original);
        const { sha256, ...body } = verified;
        // Task 04F fixture fingerprint, before bracket or arrow corrections.
        expect(sha256).toBe(
            "f2b09acb77bf777a06ce902e6f6321ae5312e8ed2bb73ff893da0e25ca299eee",
        );
        expect(sha256).toBe(
            createHash("sha256").update(JSON.stringify(body)).digest("hex"),
        );
        expect(await prepareRestore(verified)).toEqual({ win, mac });
        expect(await serializeSnapshot(verified)).toBe(text);
        expect(verified).not.toHaveProperty("firmware");
        expect(() => buildKeymapsFromYaml(AIR75, text)).toThrow(/snapshot/);
        await expect(
            deserializeSnapshot("keys: {capslock: esc}"),
        ).rejects.toThrow();
    });

    it("keeps pre-migration raw slots independent of named profile processing", async () => {
        const payloads = { win: win.slice(), mac: mac.slice() };
        for (const mode of ["win", "mac"] as const) {
            const view = new DataView(payloads[mode].buffer);
            for (const slot of [6, 68, 78, 144, 149, 150, 151, 152, 159, 255]) {
                view.setUint32(
                    slot * 4,
                    (mode === "win" ? 0xff000000 : 0xdead0000) + slot,
                    true,
                );
            }
        }
        const original = await createSnapshot(
            parseKeymapReport(response(payloads.win)),
            parseKeymapReport(response(payloads.mac)),
        );
        const text = await serializeSnapshot(original);
        const saved = serializeAir75Profile({
            keys: remapsFromKeymap(AIR75, original.win, "win"),
            mackeys: remapsFromKeymap(AIR75, original.mac, "mac"),
        });
        const sparse = buildKeymapsFromYaml(AIR75, saved);
        expect(sparse.mac[149]).toBe(original.mac[149]);
        expect(sparse.mac[255]).not.toBe(original.mac[255]);
        expect(await serializeSnapshot(original)).toBe(text);
        expect(await prepareRestore(await deserializeSnapshot(text))).toEqual(
            payloads,
        );
    });

    it("preserves unnamed slots, unknown words, flags and unsigned boundaries", async () => {
        const w = win.slice(),
            m = mac.slice();
        const values = [
            0, 1, 0x7fffffff, 0x80000000, 0xfffffffe, 0xffffffff, 0xdeadbeef,
            0x040f0000,
        ];
        for (const [i, v] of values.entries()) {
            new DataView(w.buffer).setUint32((i + 6) * 4, v, true);
            new DataView(m.buffer).setUint32((i + 149) * 4, v, true);
        }
        const original = await createSnapshot(
            parseKeymapReport(response(w)),
            parseKeymapReport(response(m)),
        );
        const restored = await prepareRestore(
            await verifySnapshot(await serializeSnapshot(original), original),
        );
        expect(restored).toEqual({ win: w, mac: m });
        expect(original.win.slice(6, 14)).toEqual(values);
        expect(original.mac.slice(149, 157)).toEqual(values);
    });

    it("deep freezes owned copies and returns isolated restore buffers", async () => {
        const input = Array(256).fill(0xffffffff);
        const copy = await createSnapshot(input, input);
        input[0] = 0;
        expect(copy.win[0]).toBe(0xffffffff);
        for (const item of [copy, copy.win, copy.mac])
            expect(Object.isFrozen(item)).toBe(true);
        (await prepareRestore(copy)).win.fill(0);
        expect((await prepareRestore(copy)).win[0]).toBe(255);
    });

    it.each(["mac", "win", "version", "model", "format", "sha256"])(
        "rejects missing %s",
        async (field) => {
            const data = JSON.parse(await serializeSnapshot(await snapshot()));
            delete data[field];
            await expect(
                deserializeSnapshot(JSON.stringify(data)),
            ).rejects.toThrow(/fields/);
            await expect(prepareRestore(data)).rejects.toThrow();
        },
    );

    it.each([
        { model: "Air75 V2" },
        { version: 2 },
        { version: "1" },
        { format: "yaml" },
        { extra: true },
        { mac: null },
        { win: [] },
        { mac: Array(257).fill(0) },
    ])("rejects schema mismatch %#", async (changes) => {
        const data = { ...(await snapshot()), ...changes };
        await expect(deserializeSnapshot(JSON.stringify(data))).rejects.toThrow(
            /Unsupported|fields|256/,
        );
    });

    it.each([
        -1,
        0x100000000,
        0.5,
        "1",
        null,
        false,
        {},
        [],
        NaN,
        Infinity,
        -Infinity,
        -0,
    ])("rejects invalid word %#", async (value) => {
        const data = JSON.parse(await serializeSnapshot(await snapshot()));
        data.mac[255] = value;
        await expect(serializeSnapshot(data)).rejects.toThrow(/unsigned/);
        if (!Object.is(value, -0))
            await expect(
                deserializeSnapshot(JSON.stringify(data)),
            ).rejects.toThrow(/unsigned/);
    });
    it("rejects sparse arrays, duplicate fields and invalid or incomplete JSON", async () => {
        await expect(
            createSnapshot(Array(256), AIR75.defaultKeymap.mac),
        ).rejects.toThrow(/unsigned/);
        const text = await serializeSnapshot(await snapshot());
        for (const bad of [
            "null",
            "[]",
            "",
            text.slice(0, -1),
            text.replace("{", '{"version":1,'),
        ]) {
            await expect(deserializeSnapshot(bad)).rejects.toThrow();
        }
    });

    it("rejects altered valid integers, mode swaps and mismatched offline reconstruction", async () => {
        const original = await snapshot();
        const macEdited = [...original.mac];
        macEdited[149] = 0x11111111;
        for (const bad of [
            { ...original, mac: macEdited },
            { ...original, win: original.mac, mac: original.win },
            { ...original, sha256: "0".repeat(64) },
        ]) {
            await expect(
                deserializeSnapshot(JSON.stringify(bad)),
            ).rejects.toThrow(/checksum/);
            await expect(prepareRestore(bad)).rejects.toThrow(/checksum/);
        }
        const other = await createSnapshot(original.win, macEdited);
        await expect(
            verifySnapshot(await serializeSnapshot(other), original),
        ).rejects.toThrow(/verification failed for mac/);
    });
});

describe("runtime snapshot boundaries", () => {
    it("copies indexed values even when the iterator lies", async () => {
        const values = Array.from({ length: 256 }, (_, i) => 0xffffffff - i);
        const input = [...values];
        Object.defineProperty(input, Symbol.iterator, {
            value: function* () {
                yield 42;
            },
        });
        const original = await createSnapshot(input, input);
        expect(original.win).toEqual(values);
        expect(original.mac).toEqual(values);
        const restored = await prepareRestore({ ...original, win: input });
        for (const bytes of [restored.win, restored.mac]) {
            expect(bytes.byteLength).toBe(1024);
            const view = new DataView(
                bytes.buffer,
                bytes.byteOffset,
                bytes.byteLength,
            );
            values.forEach((word, i) =>
                expect(view.getUint32(i * 4, true)).toBe(word),
            );
        }
        // A digest over the shortened iterator output must never authorize it.
        const { sha256: _, ...body } = original;
        const sha256 = createHash("sha256")
            .update(JSON.stringify({ ...body, win: [42] }))
            .digest("hex");
        await expect(
            prepareRestore({ ...original, win: input, sha256 }),
        ).rejects.toThrow();
    });

    it("rejects holes even if inherited or supplied by an iterator", async () => {
        const original = await snapshot();
        const input = [...original.mac];
        delete input[149];
        Object.setPrototypeOf(
            input,
            Object.assign(Object.create(Array.prototype), {
                149: original.mac[149],
            }),
        );
        Object.defineProperty(input, Symbol.iterator, {
            value: () => original.mac.values(),
        });
        await expect(createSnapshot(original.win, input)).rejects.toThrow();
        await expect(
            prepareRestore({ ...original, mac: input }),
        ).rejects.toThrow();
        await expect(
            serializeSnapshot({ ...original, mac: input }),
        ).rejects.toThrow();
    });

    it("rejects damaged snapshots in the profile loader", async () => {
        const original = await snapshot();
        const { format, ...withoutFormat } = original;
        for (const data of [
            withoutFormat,
            { format },
            { win: [] },
            { mac: null },
            { sha256: original.sha256 },
            { keys: {}, ...withoutFormat },
            { model: original.model, version: 1 },
            [original],
            "damaged",
        ]) {
            expect(() =>
                buildKeymapsFromYaml(AIR75, JSON.stringify(data)),
            ).toThrow();
        }
        for (const text of [
            "",
            "# empty",
            "{}",
            "keys: null",
            "mackeys: {}",
            "keys: {capslock: esc}",
        ]) {
            expect(() => buildKeymapsFromYaml(AIR75, text)).not.toThrow();
        }
    });
});

describe("nested snapshot separation", () => {
    it("fails closed on an oversized scan or unsupported tagged collections", () => {
        const oversized = JSON.stringify({
            keys: {},
            notes: Array(16_384).fill(0),
        });
        expect(() => buildKeymapsFromYaml(AIR75, oversized)).toThrow(
            /entry limit/,
        );
        for (const tag of [
            "!!omap [backup: {win: [1]}]",
            "!!set {mac: null}",
        ]) {
            expect(() =>
                buildKeymapsFromYaml(AIR75, "keys: {}\nextra: " + tag),
            ).toThrow(/tagged/);
        }
    });

    it("rejects embedded full and damaged snapshots, even with no metadata", async () => {
        const full = await snapshot();
        const { format: _, ...damaged } = full;
        for (const data of [
            { keys: {}, snapshot: full },
            { keys: {}, snapshot: damaged },
            {
                mackeys: {},
                history: [{ backup: { win: full.win, mac: full.mac } }],
            },
            { keys: { capslock: { key: "esc", extras: [{ win: [1] }] } } },
            { keys: {}, extra: [[{ mac: null }]] },
            { keys: {}, extra: { format: full.format } },
            { keys: {}, extra: { sha256: full.sha256 } },
        ]) {
            expect(() =>
                buildKeymapsFromYaml(AIR75, JSON.stringify(data)),
            ).toThrow(/snapshot/);
        }
    });

    it("checks repeated aliases and cycles without losing sibling entries", () => {
        for (const text of [
            "keys: {}\nnotes: &n [*n, {win: [1]}]",
            "keys: {}\nnotes: &n {self: *n, backups: [{mac: [2]}]}",
            "keys: {}\nwords: &w [1, 2]\nnotes: [{win: *w}]",
        ])
            expect(() => buildKeymapsFromYaml(AIR75, text)).toThrow(/snapshot/);
        const safe =
            "keys: {capslock: esc}\nmeta: &m {self: *m, title: demo}\nnotes: [*m, *m]";
        expect(() => buildKeymapsFromYaml(AIR75, safe)).not.toThrow();
    });

    it("accepts ordinary sparse profiles with model and version metadata", () => {
        const profile = "model: Air75\nversion: 1\nkeys: {capslock: esc}";
        const result = buildKeymapsFromYaml(AIR75, profile);
        expect(result.win[AIR75.indicesByKeyName.win.capslock!]).toBe(
            AIR75.keycodesByKeyName.esc,
        );
        expect(result.mac).toEqual(AIR75.defaultKeymap.mac);
        for (const text of [
            "model: Air75 V1\nversion: 2\nmackeys: {assistant: fnspace}",
            "metadata: {model: Air75, version: 1}\nkeys: {}\nmackeys: null",
            "version: 1\nkeys: {capslock: {raw: 4294967295}}",
            "keys: &changes {capslock: esc}\nmackeys: *changes",
        ])
            expect(() => buildKeymapsFromYaml(AIR75, text)).not.toThrow();
        expect(() =>
            buildKeymapsFromYaml(AIR75, "model: Air75\nversion: 1"),
        ).toThrow(/keys or mackeys/);
    });
});
