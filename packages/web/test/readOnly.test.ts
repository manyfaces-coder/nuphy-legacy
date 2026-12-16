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

afterEach(() => vi.unstubAllGlobals());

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
