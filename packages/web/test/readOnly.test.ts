// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    AIR75,
    buildLightingReports,
    buildSetKeymapReport,
} from "@nuphy-legacy/core";
import * as bridge from "../src/bridge.js";
import {
    keyboardFromHidDevice,
    WRITES_DISABLED,
} from "../src/webHidTransport.js";

function fakeDevice() {
    const device = {
        vendorId: 0x05ac,
        productId: 0x024f,
        productName: "Air75",
        collections: [{ usagePage: 0xff00, usage: 1 }],
        opened: false,
        open: vi.fn(),
        close: vi.fn(),
        sendFeatureReport: vi.fn(),
        receiveFeatureReport: vi.fn(),
    };
    vi.stubGlobal("navigator", {
        hid: {
            requestDevice: async () => [device],
            getDevices: async () => [device],
        },
    });
    return device;
}

afterEach(() => {
    bridge.invalidateKeyboard();
    vi.unstubAllGlobals();
});

describe("read-only WebHID application", () => {
    it("rejects configuration and lighting before opening a selected keyboard", async () => {
        const device = fakeDevice();
        await bridge.connect();
        await expect(
            bridge.writeConfig({ keys: { capslock: "esc" } }),
        ).rejects.toThrow(WRITES_DISABLED);
        await expect(bridge.setLighting({ r: 1, g: 2, b: 3 })).rejects.toThrow(
            WRITES_DISABLED,
        );
        expect(device.open).not.toHaveBeenCalled();
        expect(device.sendFeatureReport).not.toHaveBeenCalled();
    });

    it("still reads both modes using the exact short requests", async () => {
        const device = fakeDevice();
        for (const mode of ["win", "mac"] as const) {
            // Synthetic header and default payload, not a captured response.
            const report = buildSetKeymapReport(
                AIR75,
                mode,
                AIR75.defaultKeymap[mode],
            );
            device.receiveFeatureReport.mockResolvedValueOnce(
                new DataView(report.buffer),
            );
        }
        await bridge.getKeyboardInfo();
        expect(await bridge.readCurrentRemaps()).toEqual({
            keys: {},
            mackeys: {},
        });
        expect(device.sendFeatureReport.mock.calls).toEqual([
            [5, Uint8Array.of(0x84, 0xd8, 0, 0, 0)],
            [5, Uint8Array.of(0x84, 0xd4, 0, 0, 0)],
        ]);
        expect(device.receiveFeatureReport.mock.calls).toEqual([[6], [6]]);
        expect(device.close).toHaveBeenCalledTimes(2);
    });

    it("blocks RGB handshakes, malformed requests and all data writes at the adapter", async () => {
        const device = fakeDevice();
        const keyboard = keyboardFromHidDevice(device as unknown as HIDDevice);
        const channels = await keyboard.discovered.open();
        const rgb = buildLightingReports({ r: 1, g: 2, b: 3 });
        for (const report of [
            ...rgb.handshakes,
            Uint8Array.of(5, 0x84, 0xd8, 0, 0),
            Uint8Array.of(5, 0x84, 0xd8, 0, 0, 1),
            Uint8Array.of(5, 0x84, 0xd8, 0, 0, 0, 0),
        ]) {
            await expect(channels.sendRequestReport(report)).rejects.toThrow(
                WRITES_DISABLED,
            );
        }
        for (const report of [
            buildSetKeymapReport(AIR75, "win", AIR75.defaultKeymap.win),
            rgb.frame,
            rgb.config,
        ]) {
            await expect(channels.sendDataReport(report)).rejects.toThrow(
                WRITES_DISABLED,
            );
        }
        await channels.close();
        expect(device.sendFeatureReport).not.toHaveBeenCalled();
    });

    it("declines other upstream models, including on re-adoption", async () => {
        const device = fakeDevice();
        device.productName = "Air60";
        await expect(bridge.connect()).rejects.toThrow(/Air75 V1/);
        device.productName = "NuPhy Halo75";
        await expect(bridge.getKeyboardInfo()).rejects.toThrow(/Air75 V1/);
        expect(await bridge.readCurrentRemaps()).toBeNull();
        expect(device.open).not.toHaveBeenCalled();
    });
});

function view(mode: "win" | "mac") {
    const words = AIR75.defaultKeymap[mode];
    const buffer = new ArrayBuffer(1040);
    const data = new DataView(buffer, 4, 1032);
    data.setUint8(0, 6);
    words.forEach((word, index) => data.setUint32(8 + 4 * index, word, true));
    data.setUint32(8 + 4 * 149, mode === "mac" ? 0xfefe0101 : 0x80000000, true);
    return data;
}

describe("snapshot capture and offline verification", () => {
    it("exports fresh raw words, then validates without HID or writes", async () => {
        const device = fakeDevice();
        await bridge.connect();
        device.receiveFeatureReport
            .mockResolvedValueOnce(view("win"))
            .mockResolvedValueOnce(view("mac"));
        const text = await bridge.exportSnapshot();
        expect(JSON.parse(text).mac[149]).toBe(0xfefe0101);
        expect(JSON.parse(text).win[149]).toBe(0x80000000);
        expect(device.sendFeatureReport.mock.calls).toEqual([
            [5, Uint8Array.of(0x84, 0xd8, 0, 0, 0)],
            [5, Uint8Array.of(0x84, 0xd4, 0, 0, 0)],
        ]);
        expect(device.close).toHaveBeenCalledTimes(2);
        expect(() => bridge.validateConfig(text)).toThrow(/snapshot/);
        bridge.invalidateKeyboard();
        vi.stubGlobal("navigator", {});
        await expect(bridge.checkSnapshot(text)).resolves.toBeUndefined();
        await expect(bridge.checkSnapshot("keys: {}")).rejects.toThrow();
        await expect(bridge.exportSnapshot()).rejects.toThrow();
        expect(device.open).toHaveBeenCalledTimes(2);
    });

    it.each([
        "open",
        "sendFeatureReport",
        "receiveFeatureReport",
        "close",
    ] as const)(
        "aborts on %s failure without retry or partial result",
        async (stage) => {
            const device = fakeDevice();
            await bridge.connect();
            device.receiveFeatureReport.mockResolvedValue(view("win"));
            device[stage].mockRejectedValueOnce(new Error("Disconnected"));
            await expect(bridge.exportSnapshot()).rejects.toThrow();
            expect(device.open).toHaveBeenCalledTimes(1);
            expect(
                device.sendFeatureReport.mock.calls.length,
            ).toBeLessThanOrEqual(1);
            expect(device.close).toHaveBeenCalledTimes(
                stage === "open" ? 0 : 1,
            );
        },
    );

    it.each(["failed", "truncated", "oversized", "wrong ID"] as const)(
        "cannot combine a first read with a %s second read",
        async (failure) => {
            const device = fakeDevice();
            await bridge.connect();
            device.receiveFeatureReport.mockResolvedValueOnce(view("win"));
            if (failure === "failed")
                device.receiveFeatureReport.mockRejectedValueOnce(
                    new Error("read failed"),
                );
            else {
                const data = new DataView(
                    new ArrayBuffer(
                        failure === "truncated"
                            ? 1031
                            : failure === "oversized"
                              ? 1033
                              : 1032,
                    ),
                );
                data.setUint8(0, failure === "wrong ID" ? 5 : 6);
                device.receiveFeatureReport.mockResolvedValueOnce(data);
            }
            await expect(bridge.exportSnapshot()).rejects.toThrow();
            expect(device.close).toHaveBeenCalledTimes(2);
            expect(device.sendFeatureReport).toHaveBeenCalledTimes(2);
        },
    );

    it.each([1, 2])(
        "discards a late successful response after disconnect in mode %i",
        async (step) => {
            const device = fakeDevice();
            await bridge.connect();
            let reads = 0;
            device.receiveFeatureReport.mockImplementation(() => {
                if (++reads === step)
                    bridge.disconnect(device as unknown as HIDDevice);
                return view("win");
            });
            await expect(bridge.exportSnapshot()).rejects.toThrow(
                /disconnected/,
            );
            expect(device.sendFeatureReport).toHaveBeenCalledTimes(step);
            await expect(bridge.exportSnapshot()).rejects.toThrow();
        },
    );

    it("rejects interleaving with a profile export and invalidates on re-selection", async () => {
        const device = fakeDevice();
        await bridge.connect();
        device.receiveFeatureReport.mockResolvedValue(view("win"));
        const pending = bridge.exportSnapshot();
        const overlap = bridge.readCurrentRemaps();
        const reselect = bridge.connect();
        await expect(overlap).rejects.toThrow(/already/);
        await reselect;
        await expect(pending).rejects.toThrow(/changed/);
        expect(device.open).toHaveBeenCalledTimes(1);
    });

    it("rejects ambiguous candidates before opening", async () => {
        const device = fakeDevice();
        vi.stubGlobal("navigator", {
            hid: { requestDevice: async () => [device, { ...device }] },
        });
        await expect(bridge.connect()).rejects.toThrow(/Ambiguous/);
        await expect(bridge.exportSnapshot()).rejects.toThrow();
        expect(device.open).not.toHaveBeenCalled();
    });

    it("keeps the transport locked for all direct core write methods", async () => {
        const device = fakeDevice();
        device.receiveFeatureReport.mockResolvedValue(view("win"));
        const kb = keyboardFromHidDevice(device as unknown as HIDDevice);
        await expect(kb.setKeymap(AIR75.defaultKeymap.win)).rejects.toThrow(
            WRITES_DISABLED,
        );
        await expect(kb.setKeymapFromYaml("keys: {}")).rejects.toThrow(
            WRITES_DISABLED,
        );
        await expect(kb.resetKeymap()).rejects.toThrow(WRITES_DISABLED);
        await expect(kb.setLighting({ r: 1, g: 2, b: 3 })).rejects.toThrow(
            WRITES_DISABLED,
        );
        // Only legacy read primes can reach the fake device.
        expect(device.sendFeatureReport.mock.calls).toEqual([
            [5, Uint8Array.of(0x84, 0xd8, 0, 0, 0)],
            [5, Uint8Array.of(0x84, 0xd4, 0, 0, 0)],
            [5, Uint8Array.of(0x84, 0xd8, 0, 0, 0)],
        ]);
    });
});

function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
        resolve = done;
    });
    return { resolve, promise };
}

const winRequest = Uint8Array.of(5, 0x84, 0xd8, 0, 0, 0);
const asHid = (device: ReturnType<typeof fakeDevice>) =>
    device as unknown as HIDDevice;

describe("per-device transaction safety", () => {
    it("excludes direct wrappers and raw opens throughout capture, including verification", async () => {
        const device = fakeDevice();
        await bridge.connect();
        const other = keyboardFromHidDevice(asHid(device));
        const entered = deferred(),
            release = deferred();
        device.sendFeatureReport.mockImplementationOnce(async () => {
            entered.resolve();
            await release.promise;
        });
        device.receiveFeatureReport
            .mockResolvedValueOnce(view("win"))
            .mockResolvedValueOnce(view("mac"));
        const digest = crypto.subtle.digest.bind(crypto.subtle);
        const hashing = deferred(),
            finish = deferred();
        const spy = vi
            .spyOn(crypto.subtle, "digest")
            .mockImplementationOnce(async (algorithm, data) => {
                hashing.resolve();
                await finish.promise;
                return digest(algorithm, data);
            });
        const pending = bridge.exportSnapshot();
        try {
            await entered.promise;
            await expect(other.getKeymap("mac")).rejects.toThrow(/already/);
            await expect(other.discovered.open()).rejects.toThrow(/already/);
            expect(device.open).toHaveBeenCalledTimes(1);
            expect(device.close).not.toHaveBeenCalled();
            release.resolve();
            await hashing.promise;
            await expect(other.discovered.open()).rejects.toThrow(/already/);
        } finally {
            release.resolve();
            finish.resolve();
            spy.mockRestore();
        }
        const snapshot = JSON.parse(await pending);
        expect(snapshot.win[149]).toBe(0x80000000);
        expect(snapshot.mac[149]).toBe(0xfefe0101);
        expect(device.open).toHaveBeenCalledTimes(2);
        expect(device.close).toHaveBeenCalledTimes(2);
    });

    it("reserves pending opens and closes, and makes old channels harmless", async () => {
        const device = fakeDevice();
        await bridge.connect();
        const a = keyboardFromHidDevice(asHid(device)),
            b = keyboardFromHidDevice(asHid(device));
        const opening = deferred(),
            closing = deferred();
        device.open.mockReturnValueOnce(opening.promise);
        device.close.mockReturnValueOnce(closing.promise);
        const pending = a.discovered.open();
        await expect(b.discovered.open()).rejects.toThrow(/already/);
        opening.resolve();
        const old = await pending;
        await expect(bridge.exportSnapshot()).rejects.toThrow(/already/);
        const cleanup = old.close();
        await expect(b.discovered.open()).rejects.toThrow(/already/);
        closing.resolve();
        await cleanup;
        const fresh = await b.discovered.open();
        await old.close();
        await expect(old.sendRequestReport(winRequest)).rejects.toThrow();
        await expect(old.receiveDataReport(6, 2047)).rejects.toThrow();
        await expect(a.discovered.open()).rejects.toThrow(/already/);
        expect(device.close).toHaveBeenCalledTimes(1);
        expect(device.sendFeatureReport).not.toHaveBeenCalled();
        expect(device.receiveFeatureReport).not.toHaveBeenCalled();
        await fresh.close();
    });

    it("rejects concurrent stages and premature cleanup on a single channel", async () => {
        const device = fakeDevice();
        const kb = keyboardFromHidDevice(asHid(device));
        const ch = await kb.discovered.open();
        const gate = deferred();
        device.sendFeatureReport.mockReturnValueOnce(gate.promise);
        const send = ch.sendRequestReport(winRequest);
        await expect(ch.close()).rejects.toThrow();
        await expect(ch.sendRequestReport(winRequest)).rejects.toThrow();
        await expect(ch.receiveDataReport(6, 2047)).rejects.toThrow();
        await expect(kb.discovered.open()).rejects.toThrow();
        gate.resolve();
        await send;
        await ch.close();
        expect(device.sendFeatureReport).toHaveBeenCalledTimes(1);
        expect(device.close).toHaveBeenCalledTimes(1);
    });

    it("uses only owned read bytes and an allowlist independent of descriptors", async () => {
        const device = fakeDevice();
        const ch = await keyboardFromHidDevice(asHid(device)).discovered.open();
        for (const bad of [
            Uint16Array.from(winRequest),
            Uint8ClampedArray.from(winRequest),
            Int16Array.from(winRequest),
            [...winRequest],
            winRequest.buffer,
            new DataView(winRequest.buffer),
            null,
            Uint8Array.of(6, ...winRequest.slice(1)),
        ]) {
            await expect(
                ch.sendRequestReport(bad as Uint8Array),
            ).rejects.toThrow();
        }
        await expect(ch.receiveDataReport(5, 2047)).rejects.toThrow();
        const header = AIR75.getKeymapHeader.win as number[];
        const before = [...header];
        try {
            header[1] = 0x83;
            await expect(
                ch.sendRequestReport(Uint8Array.from(header)),
            ).rejects.toThrow(WRITES_DISABLED);
        } finally {
            header.splice(0, header.length, ...before);
        }
        expect(device.sendFeatureReport).not.toHaveBeenCalled();
        expect(device.receiveFeatureReport).not.toHaveBeenCalled();
        const input = Uint8Array.of(99, ...winRequest, 99).subarray(1, 7);
        Object.defineProperty(input, "slice", {
            value: () => Uint8Array.of(42),
        });
        await ch.sendRequestReport(input);
        input.fill(0);
        expect(device.sendFeatureReport.mock.calls).toEqual([
            [5, winRequest.slice(1)],
        ]);
        await ch.close();
    });

    for (const mode of [1, 2]) {
        it.each([
            "open",
            "sendFeatureReport",
            "receiveFeatureReport",
            "close",
        ] as const)(
            `stops on disconnect during %s in mode ${mode}`,
            async (stage) => {
                const device = fakeDevice();
                await bridge.connect();
                device.receiveFeatureReport.mockResolvedValue(view("win"));
                let calls = 0;
                device[stage].mockImplementation(async () => {
                    if (++calls === mode) bridge.disconnect(asHid(device));
                    if (stage === "receiveFeatureReport") return view("win");
                });
                await expect(bridge.exportSnapshot()).rejects.toThrow(
                    /disconnected/,
                );
                expect(device.open).toHaveBeenCalledTimes(mode);
                expect(device.sendFeatureReport).toHaveBeenCalledTimes(
                    stage === "open" ? mode - 1 : mode,
                );
                expect(device.receiveFeatureReport).toHaveBeenCalledTimes(
                    stage === "open" || stage === "sendFeatureReport"
                        ? mode - 1
                        : mode,
                );
                expect(device.close).toHaveBeenCalledTimes(mode);
            },
        );
    }

    it.each([
        "open",
        "sendFeatureReport",
        "receiveFeatureReport",
        "close",
    ] as const)(
        "recovers ownership after second-mode %s rejection",
        async (stage) => {
            const device = fakeDevice();
            await bridge.connect();
            device.receiveFeatureReport.mockResolvedValue(view("win"));
            device[stage]
                .mockResolvedValueOnce(
                    stage === "receiveFeatureReport" ? view("win") : undefined,
                )
                .mockRejectedValueOnce(new Error("stage failed"));
            await expect(bridge.exportSnapshot()).rejects.toThrow();
            expect(device.open).toHaveBeenCalledTimes(2);
            expect(device.close).toHaveBeenCalledTimes(
                stage === "open" ? 1 : 2,
            );
            // Identical, correctly framed responses are possible.
            const data = JSON.parse(await bridge.exportSnapshot());
            expect(data.win).toEqual(data.mac);
        },
    );

    it("lets a different device proceed while the old read drains", async () => {
        const a = fakeDevice();
        await bridge.connect();
        const gate = deferred(),
            entered = deferred();
        a.receiveFeatureReport.mockImplementation(async () => {
            entered.resolve();
            await gate.promise;
            return view("win");
        });
        const pending = bridge.exportSnapshot();
        await entered.promise;
        bridge.disconnect(asHid(a));
        const b = fakeDevice();
        await bridge.connect();
        b.receiveFeatureReport.mockResolvedValue(view("mac"));
        try {
            await expect(bridge.exportSnapshot()).resolves.toBeTypeOf("string");
        } finally {
            gate.resolve();
            await expect(pending).rejects.toThrow(/disconnected/);
        }
        expect(a.close).toHaveBeenCalledTimes(1);
        expect(b.close).toHaveBeenCalledTimes(2);
        expect(bridge.disconnect(asHid(a))).toBe(false);
        await expect(bridge.readCurrentRemaps()).resolves.not.toBeNull();
    });
});

describe("session boundaries", () => {
    it("keeps a cancelled owner until cleanup and discards late direct reads", async () => {
        const device = fakeDevice();
        await bridge.connect();
        const kb = keyboardFromHidDevice(asHid(device));
        const entered = deferred(),
            release = deferred();
        device.receiveFeatureReport.mockResolvedValue(view("win"));
        device.close.mockImplementationOnce(async () => {
            entered.resolve();
            await release.promise;
        });
        const old = kb.getKeymap("win");
        await entered.promise;
        bridge.disconnect(asHid(device));
        await bridge.connect();
        await expect(bridge.exportSnapshot()).rejects.toThrow(/already/);
        expect(device.open).toHaveBeenCalledTimes(1);
        release.resolve();
        await expect(old).rejects.toThrow(/disconnected/);
        await expect(bridge.exportSnapshot()).resolves.toBeTypeOf("string");
        expect(device.close).toHaveBeenCalledTimes(3);
    });

    it("rejects cancellation during offline digest verification", async () => {
        const device = fakeDevice();
        await bridge.connect();
        device.receiveFeatureReport.mockResolvedValue(view("mac"));
        const digest = crypto.subtle.digest.bind(crypto.subtle);
        const spy = vi
            .spyOn(crypto.subtle, "digest")
            .mockImplementationOnce(async (algorithm, data) => {
                bridge.disconnect(asHid(device));
                return digest(algorithm, data);
            });
        try {
            await expect(bridge.exportSnapshot()).rejects.toThrow(
                /disconnected/,
            );
        } finally {
            spy.mockRestore();
        }
        expect(device.close).toHaveBeenCalledTimes(2);
        expect(device.sendFeatureReport).toHaveBeenCalledTimes(2);
    });

    it("ignores a chooser that resolves after a newer selection", async () => {
        const a = fakeDevice();
        const gate = deferred();
        vi.stubGlobal("navigator", {
            hid: {
                requestDevice: async () => {
                    await gate.promise;
                    return [a];
                },
            },
        });
        const pending = bridge.connect();
        const b = fakeDevice();
        await bridge.connect();
        gate.resolve();
        await expect(pending).rejects.toThrow(/changed/);
        b.receiveFeatureReport.mockResolvedValue(view("win"));
        await bridge.exportSnapshot();
        expect(a.open).not.toHaveBeenCalled();
        expect(b.open).toHaveBeenCalledTimes(2);
    });

    it("documents that framing cannot identify swapped firmware responses", async () => {
        const device = fakeDevice();
        await bridge.connect();
        device.receiveFeatureReport
            .mockResolvedValueOnce(view("mac"))
            .mockResolvedValueOnce(view("win"));
        const text = await bridge.exportSnapshot();
        await bridge.checkSnapshot(text);
        expect(JSON.parse(text).win[149]).toBe(0xfefe0101);
        expect(JSON.parse(text).mac[149]).toBe(0x80000000);
    });
});

describe("disconnects before device adoption", () => {
    it.each(["connect", "getKeyboardInfo"] as const)(
        "rejects a disconnected candidate from a pending %s",
        async (method) => {
            const device = fakeDevice();
            const gate = deferred();
            const choose = async () => {
                await gate.promise;
                return [device];
            };
            vi.stubGlobal("navigator", {
                hid: { requestDevice: choose, getDevices: choose },
            });
            const pending = bridge[method]();
            bridge.disconnect(asHid(device));
            gate.resolve();
            await expect(pending).rejects.toThrow(/disconnect/i);
            expect(await bridge.readCurrentRemaps()).toBeNull();
            await expect(bridge.exportSnapshot()).rejects.toThrow();
            expect(device.open).not.toHaveBeenCalled();
            expect(device.sendFeatureReport).not.toHaveBeenCalled();
        },
    );

    it("requires a fresh choice if the same object reconnects during selection", async () => {
        const device = fakeDevice();
        const pending = bridge.connect();
        bridge.disconnect(asHid(device));
        // A responsive device again cannot validate the pre-disconnect result.
        device.receiveFeatureReport.mockResolvedValue(view("win"));
        await expect(pending).rejects.toThrow(/disconnect/i);
        expect(device.open).not.toHaveBeenCalled();
        await bridge.connect();
        await expect(bridge.exportSnapshot()).resolves.toBeTypeOf("string");
        expect(device.open).toHaveBeenCalledTimes(2);
    });

    it("keeps an unrelated choice with identical USB identifiers valid", async () => {
        const other = fakeDevice();
        const device = fakeDevice();
        const pending = bridge.connect();
        bridge.disconnect(asHid(other));
        await expect(pending).resolves.toMatchObject({ kind: "Air75" });
        device.receiveFeatureReport.mockResolvedValue(view("mac"));
        await bridge.exportSnapshot();
        expect(other.open).not.toHaveBeenCalled();
        expect(device.open).toHaveBeenCalledTimes(2);
    });

    it.each(["same", "different"])(
        "never lets the stale chooser invalidate a newer %s device selection",
        async (which) => {
            const old = fakeDevice();
            const next = which === "same" ? old : fakeDevice();
            const gate = deferred();
            const requestDevice = vi
                .fn()
                .mockImplementationOnce(async () => {
                    await gate.promise;
                    return [old];
                })
                .mockResolvedValueOnce([next]);
            vi.stubGlobal("navigator", { hid: { requestDevice } });
            const stale = bridge.connect();
            bridge.disconnect(asHid(old));
            await bridge.connect();
            const session = bridge.currentSession();
            gate.resolve();
            await expect(stale).rejects.toThrow(/changed/);
            expect(bridge.currentSession()).toBe(session);
            next.receiveFeatureReport.mockResolvedValue(view("mac"));
            await expect(bridge.exportSnapshot()).resolves.toBeTypeOf("string");
            expect(next.open).toHaveBeenCalledTimes(2);
            if (old !== next) expect(old.open).not.toHaveBeenCalled();
        },
    );
});
