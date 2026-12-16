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

// A keymap read begins with a feature SET. Allow only the two exact
// requests. RGB handshakes also use ID 5, so the ID alone is insufficient.
function isKeymapRequest(report: Uint8Array): boolean {
    const { win, mac } = AIR75.getKeymapHeader;
    return [win, mac].some(
        (header) =>
            report.length === header.length &&
            header.every((byte, i) => byte === report[i]),
    );
}

/** True if this HIDDevice entry is the NuPhy vendor-specific collection. */
export function isVendorCollection(device: HIDDevice): boolean {
    return device.collections.some(
        (c) => c.usagePage === USAGE_PAGE && c.usage === USAGE,
    );
}

async function openChannels(device: HIDDevice): Promise<HidChannels> {
    if (!device.opened) {
        try {
            await device.open();
        } catch {
            throw new PermissionsError(hidAccessFailureMessage("web"));
        }
    }

    // Unlike hidapi, WebHID passes the report ID separately from the data,
    // and Chrome routes reports to the right collection by report ID; the
    // request and data channels are therefore the same device here.
    return {
        async sendRequestReport(report) {
            if (!isKeymapRequest(report)) {
                throw new Error(WRITES_DISABLED);
            }
            await device.sendFeatureReport(report[0]!, report.slice(1));
        },
        async sendDataReport() {
            throw new Error(WRITES_DISABLED);
        },
        async receiveDataReport(reportId) {
            // Chrome's returned DataView includes the report ID as byte 0,
            // matching the hidapi convention the core expects.
            const view = await device.receiveFeatureReport(reportId);
            return new Uint8Array(
                view.buffer,
                view.byteOffset,
                view.byteLength,
            );
        },
        async close() {
            await device.close();
        },
    };
}

/**
 * Wraps a WebHID device in a NuPhyKeyboard. Throws UnsupportedKeyboardError
 * for NuPhy-like devices that are not supported models.
 */
export function keyboardFromHidDevice(device: HIDDevice): NuPhyKeyboard {
    if (
        device.vendorId !== VENDOR_ID ||
        device.productId !== PRODUCT_ID ||
        device.productName !== AIR75.productString ||
        !isVendorCollection(device)
    ) {
        throw new UnsupportedKeyboardError(
            "This read-only preview targets the wired Air75 V1 only.",
        );
    }
    return new NuPhyKeyboard(AIR75, {
        productString: device.productName,
        // WebHID does not expose bcdDevice, so firmwareVersion is left
        // undefined in the browser.
        open: () => openChannels(device),
    });
}
