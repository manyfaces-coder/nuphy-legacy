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
import {
    AIR75,
    DATA_REPORT_ID,
    HidChannels,
    NuPhyKeyboard,
    PermissionsError,
    USAGE,
    USAGE_PAGE,
    UnsupportedKeyboardError,
    hidAccessFailureMessage,
    PRODUCT_ID,
    VENDOR_ID,
} from "@nuphy-legacy/core";

export const WRITES_DISABLED =
    "Keyboard writes are disabled until complete backups and readback verification are available.";

// Reviewed Air75 requests (Task 02, section 2). Pin both the allowed bytes
// and their mode assignment independently of the mutable core descriptors.
const requests = Object.freeze({
    win: Object.freeze([5, 0x84, 0xd8, 0, 0, 0]),
    mac: Object.freeze([5, 0x84, 0xd4, 0, 0, 0]),
});
const descriptor = Object.freeze({
    ...AIR75,
    productString: "Air75",
    getKeymapHeader: requests,
});

function checkedRequest(report: Uint8Array) {
    // Use the built-in typed array brand, not caller-supplied length, slice,
    // iterator or Symbol.toStringTag properties.
    if (
        !ArrayBuffer.isView(report) ||
        Reflect.get(
            Object.getPrototypeOf(Uint8Array.prototype),
            Symbol.toStringTag,
            report,
        ) !== "Uint8Array"
    ) {
        throw new Error(WRITES_DISABLED);
    }
    const bytes = new Uint8Array(report);
    if (
        ![requests.win, requests.mac].some(
            (header) =>
                bytes.byteLength === header.length &&
                header.every((byte, i) => bytes[i] === byte),
        )
    ) {
        throw new Error(WRITES_DISABLED);
    }
    return bytes;
}

/** True if this HIDDevice entry is the NuPhy vendor-specific collection. */
export function isVendorCollection(device: HIDDevice): boolean {
    return device.collections.some(
        (c) => c.usagePage === USAGE_PAGE && c.usage === USAGE,
    );
}

function checkDevice(device: HIDDevice) {
    if (
        device.vendorId !== VENDOR_ID ||
        device.productId !== PRODUCT_ID ||
        device.productName !== descriptor.productString ||
        !isVendorCollection(device)
    ) {
        throw new UnsupportedKeyboardError(
            "This read-only preview targets the wired Air75 V1 only.",
        );
    }
}

// Acquire synchronously before the first await. Cancellation stops further
// I/O but never transfers ownership while an open, report or close is pending.
type Owner = { cancelled: boolean };
const owners = new WeakMap<HIDDevice, Owner>();

function acquire(device: HIDDevice): Owner {
    checkDevice(device);
    if (owners.has(device))
        throw new Error("A keymap read is already in progress.");
    const owner = { cancelled: false };
    owners.set(device, owner);
    return owner;
}

function checkOwner(device: HIDDevice, owner: Owner) {
    if (owner.cancelled || owners.get(device) !== owner) {
        throw new Error("Keyboard disconnected or changed during read.");
    }
}

function release(device: HIDDevice, owner: Owner) {
    if (owners.get(device) === owner) owners.delete(device);
}

export function cancelDeviceOperations(device: HIDDevice) {
    const owner = owners.get(device);
    if (owner) owner.cancelled = true;
}

async function openChannels(
    device: HIDDevice,
    transaction?: Owner,
): Promise<HidChannels> {
    const owner = transaction ?? acquire(device);
    let closed = false;
    let busy = false;

    async function close() {
        if (closed || owners.get(device) !== owner) return;
        if (busy) throw new Error("A feature report is still pending.");
        closed = true;
        try {
            await device.close();
            // A direct getKeymap must also discard a result if disconnected
            // while its final close was pending.
            checkOwner(device, owner);
        } finally {
            if (!transaction) release(device, owner);
        }
    }

    checkOwner(device, owner);
    if (!device.opened) {
        try {
            await device.open();
        } catch {
            if (!transaction) release(device, owner);
            throw new PermissionsError(hidAccessFailureMessage("web"));
        }
    }
    if (owner.cancelled) await close(); // Cleans up, then rejects cancellation.

    async function stage<T>(run: () => Promise<T>): Promise<T> {
        checkOwner(device, owner);
        if (closed || busy) throw new Error("Channel closed or busy.");
        busy = true;
        try {
            const result = await run();
            checkOwner(device, owner);
            return result;
        } finally {
            busy = false;
        }
    }

    return {
        async sendRequestReport(report) {
            const bytes = checkedRequest(report);
            await stage(() =>
                device.sendFeatureReport(bytes[0]!, bytes.subarray(1)),
            );
        },
        async sendDataReport() {
            throw new Error(WRITES_DISABLED);
        },
        async receiveDataReport(reportId) {
            if (reportId !== DATA_REPORT_ID)
                throw new Error("Unexpected feature report ID.");
            const view = await stage(() =>
                device.receiveFeatureReport(reportId),
            );
            return new Uint8Array(
                view.buffer,
                view.byteOffset,
                view.byteLength,
            );
        },
        close,
    };
}

/** Direct callers own one channel from open through completed close. */
export function keyboardFromHidDevice(device: HIDDevice): NuPhyKeyboard {
    checkDevice(device);
    return new NuPhyKeyboard(descriptor, {
        productString: device.productName,
        open: () => openChannels(device),
    });
}

/** Keep the reservation private across both normal open/close cycles and
 * offline verification. No caller receives the transaction's channel. */
export async function readKeymapPair<T>(
    device: HIDDevice,
    finish: (win: number[], mac: number[]) => Promise<T>,
): Promise<T> {
    const owner = acquire(device);
    try {
        const kb = new NuPhyKeyboard(descriptor, {
            productString: device.productName,
            open: () => openChannels(device, owner),
        });
        const win = await kb.getKeymap("win");
        checkOwner(device, owner);
        const mac = await kb.getKeymap("mac");
        checkOwner(device, owner);
        const result = await finish(win, mac);
        checkOwner(device, owner);
        return result;
    } finally {
        release(device, owner);
    }
}
