/*
    Nupsi, derived from Nudelta Console
    Copyright (C) 2022-2026 Mohamed Gaber

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/
import type { ConnectionAttempt } from "./connection.js";
import {
    LightingOptions,
    NuPhyKeyboard,
    PRODUCT_ID,
    Air75BracketIds,
    YamlProfile,
    USAGE,
    USAGE_PAGE,
    VENDOR_ID,
    createSnapshot,
    serializeSnapshot,
    verifySnapshot,
    remapsFromKeymap,
    parseYamlEditorProfile,
    previewAir75Profile,
    type PreviewStrategy,
    describeAir75Word,
} from "@nuphy-legacy/core";
import {
    WRITES_DISABLED,
    cancelDeviceOperations,
    readKeymapPair,
    diagnoseKeymapReads,
    diagnosticFailure,
    type DiagnosticSequence,
    isVendorCollection,
    keyboardFromHidDevice,
} from "./webHidTransport.js";

import { compareLightingReportSizes } from "./rgbReportSizes.js";

export { WRITES_DISABLED, describeAir75Word };
export { diagnosticOrder } from "./webHidTransport.js";
/** File-only comparison. This entry point never uses the selected device. */
export async function compareProfileFiles(
    snapshotText: string,
    profileText: string,
    air75BracketIds?: Air75BracketIds,
    strategy: PreviewStrategy = "merge",
) {
    return previewAir75Profile(snapshotText, profileText, {
        air75BracketIds,
        strategy,
    });
}
export {
    AmbiguousBracketsError,
    ReplacementError,
    ProtectedFnError,
    serializeAir75Profile,
} from "@nuphy-legacy/core";

export interface KeyboardInfo {
    info: string;
    kind: string;
}

let keyboard: NuPhyKeyboard | null = null;
let selected: HIDDevice | null = null;
let session = 0;
// A chooser can return a device after its disconnect event. Match by object
// and selection attempt so other keyboards and fresh choices remain valid.
const disconnectedIn = new WeakMap<HIDDevice, number>();

export function currentSession(): number {
    return session;
}

export function invalidateKeyboard(): void {
    if (selected) cancelDeviceOperations(selected);
    selected = null;
    session++;
    keyboard = null;
}

export function disconnect(device: HIDDevice): boolean {
    disconnectedIn.set(device, session);
    if (device !== selected) {
        cancelDeviceOperations(device);
        return false;
    }
    invalidateKeyboard();
    return true;
}

/** WebHID is Chromium-only as of 2026. */
export function isSupported(): boolean {
    return "hid" in navigator;
}

function adopt(
    devices: HIDDevice[],
    token: number,
    trace?: ConnectionAttempt,
): KeyboardInfo | null {
    trace?.at("selection");
    if (token !== session) {
        trace?.fail("stale");
        throw new Error("Keyboard selection changed.");
    }
    const candidates = devices.filter(isVendorCollection);
    if (candidates.length > 1) {
        trace?.fail("ambiguous");
        throw new Error("Ambiguous keyboard selection. Connect one Air75 V1.");
    }
    const device = candidates[0] ?? null;
    if (device === null) {
        trace?.fail(devices.length ? "unsupported" : "empty");
        return null;
    }
    if (disconnectedIn.get(device) === token) {
        trace?.fail("disconnected");
        throw new Error(
            "Keyboard disconnected during selection. Choose it again.",
        );
    }
    keyboard = keyboardFromHidDevice(device);
    selected = device;
    return {
        info: `NuPhy ${keyboard.name}`,
        kind: keyboard.name,
    };
}

/** Prompts the user to pick their keyboard. Must be called on a user gesture. */
export async function connect(
    trace?: ConnectionAttempt,
): Promise<KeyboardInfo | null> {
    invalidateKeyboard();
    const token = session;
    const devices = await navigator.hid.requestDevice({
        filters: [
            {
                vendorId: VENDOR_ID,
                productId: PRODUCT_ID,
                usagePage: USAGE_PAGE,
                usage: USAGE,
            },
        ],
    });
    return adopt(devices, token, trace);
}

/** Re-adopts a keyboard the user has already granted access to, if any. */
export async function getKeyboardInfo(): Promise<KeyboardInfo | null> {
    invalidateKeyboard();
    const token = session;
    const devices = await navigator.hid.getDevices();
    return adopt(
        devices.filter(
            (d) => d.vendorId === VENDOR_ID && d.productId === PRODUCT_ID,
        ),
        token,
    );
}

function requireKeyboard(): NuPhyKeyboard {
    if (keyboard === null) {
        throw new Error("The keyboard was unplugged.");
    }
    return keyboard;
}

/** A saved profile may contain raw words from named slots. */
export function validateConfig(
    yamlText: string,
    air75BracketIds?: Air75BracketIds,
) {
    return parseYamlEditorProfile(requireKeyboard().descriptor, yamlText, {
        air75BracketIds,
    });
}

// Reject before opening a device, even for direct callers outside the UI.
export async function writeConfig(_config: unknown): Promise<never> {
    throw new Error(WRITES_DISABLED);
}

export async function setLighting(_options: LightingOptions): Promise<never> {
    throw new Error(WRITES_DISABLED);
}

export type CurrentRemaps = YamlProfile;

async function readBoth<T>(
    finish: (kb: NuPhyKeyboard, win: number[], mac: number[]) => Promise<T>,
    trace?: ConnectionAttempt,
): Promise<T> {
    const kb = requireKeyboard();
    if (!selected) throw new Error("The keyboard was unplugged.");
    const token = session;
    const result = await readKeymapPair(
        selected,
        (win, mac) => finish(kb, win, mac),
        trace,
    );
    if (session !== token)
        throw new Error("Keyboard disconnected or changed during read.");
    return result;
}

export async function readCurrentRemaps(
    trace?: ConnectionAttempt,
): Promise<CurrentRemaps | null> {
    if (keyboard === null) return null;
    return readBoth(
        async (kb, win, mac) => ({
            keys: remapsFromKeymap(kb.descriptor, win, "win"),
            mackeys: remapsFromKeymap(kb.descriptor, mac, "mac"),
        }),
        trace,
    );
}

export async function exportSnapshot(): Promise<string> {
    return readBoth(async (_kb, win, mac) => {
        const snapshot = await createSnapshot(win, mac);
        const text = await serializeSnapshot(snapshot);
        await verifySnapshot(text, snapshot);
        return text;
    });
}

/** One explicit diagnostic on the already selected session; never reconnect. */
export async function diagnoseReads(
    signal: AbortSignal,
    sequence: DiagnosticSequence = "win",
) {
    if (!selected || !keyboard)
        return diagnosticFailure("not-connected", 0, sequence);
    const token = session;
    const device = selected;
    const result = await diagnoseKeymapReads(device, signal, sequence);
    return token === session && device === selected && !signal.aborted
        ? result
        : diagnosticFailure("session-ended", result.completed, sequence);
}

/** Only the metadata already on the adopted object; no HID calls. */
export function inspectRgbReportSizes() {
    if (!selected || !keyboard) return null;
    return compareLightingReportSizes(selected.collections);
}

export async function checkSnapshot(text: string): Promise<void> {
    await verifySnapshot(text);
}
