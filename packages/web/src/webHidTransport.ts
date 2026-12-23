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
    AIR75,
    DATA_REPORT_ID,
    MAX_REPORT_SIZE,
    HidChannels,
    NuPhyKeyboard,
    PermissionsError,
    USAGE,
    USAGE_PAGE,
    UnsupportedKeyboardError,
    hidAccessFailureMessage,
    PRODUCT_ID,
    VENDOR_ID,
    buildGetKeymapRequest,
    parseKeymapReport,
    type KeyboardMode,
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

function acquire(device: HIDDevice, trace?: ConnectionAttempt): Owner {
    checkDevice(device);
    if (owners.has(device)) {
        trace?.fail("busy");
        throw new Error("A keymap read is already in progress.");
    }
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
    trace?: ConnectionAttempt,
): Promise<HidChannels> {
    const owner = transaction ?? acquire(device);
    let closed = false;
    let busy = false;

    async function close() {
        if (closed || owners.get(device) !== owner) return;
        if (busy) throw new Error("A feature report is still pending.");
        closed = true;
        try {
            try {
                await device.close();
            } catch (error) {
                trace?.closing(error);
                throw error;
            }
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
        } catch (error) {
            trace?.caught(error);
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
        } catch (error) {
            trace?.caught(error);
            throw error;
        } finally {
            busy = false;
        }
    }

    return {
        async sendRequestReport(report) {
            trace?.at("request", trace.mode);
            const bytes = checkedRequest(report);
            await stage(() =>
                device.sendFeatureReport(bytes[0]!, bytes.subarray(1)),
            );
        },
        async sendDataReport() {
            throw new Error(WRITES_DISABLED);
        },
        async receiveDataReport(reportId) {
            trace?.at("receive", trace.mode);
            if (reportId !== DATA_REPORT_ID)
                throw new Error("Unexpected feature report ID.");
            const view = await stage(() =>
                device.receiveFeatureReport(reportId),
            );
            trace?.at("validation", trace.mode);
            const bytes = new Uint8Array(
                view.buffer,
                view.byteOffset,
                view.byteLength,
            );
            // The core parser still decides validity. Preserve observable
            // shape failures even when its finally-close also throws.
            if (trace && (bytes.length !== 1032 || bytes[0] !== DATA_REPORT_ID))
                trace.fail("invalid-data");
            return bytes;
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
    trace?: ConnectionAttempt,
): Promise<T> {
    const owner = acquire(device, trace);
    try {
        const kb = new NuPhyKeyboard(descriptor, {
            productString: device.productName,
            open: () => openChannels(device, owner, trace),
        });
        trace?.at("open", "win");
        const win = await kb.getKeymap("win");
        checkOwner(device, owner);
        trace?.at("open", "mac");
        const mac = await kb.getKeymap("mac");
        checkOwner(device, owner);
        trace?.at("pair");
        const result = await finish(win, mac);
        checkOwner(device, owner);
        return result;
    } finally {
        release(device, owner);
    }
}

// These are request labels, not independently identified response modes.
const diagnosticOrders = {
    win: Object.freeze(["win", "mac", "mac", "win"] as const),
    mac: Object.freeze(["mac", "win", "win", "mac"] as const),
    both: Object.freeze([
        "win",
        "mac",
        "mac",
        "win",
        "mac",
        "win",
        "win",
        "mac",
    ] as const),
};

export type DiagnosticSequence = KeyboardMode | "both";

export function diagnosticOrder(sequence: DiagnosticSequence) {
    return sequence === "both"
        ? diagnosticOrders.both
        : sequence === "mac"
          ? diagnosticOrders.mac
          : diagnosticOrders.win;
}

function diagnosticBase(sequence: DiagnosticSequence) {
    return {
        format:
            sequence === "both"
                ? "air75-read-diagnostics-v2"
                : "air75-read-diagnostics-v1",
        requestOrder: diagnosticOrder(sequence),
        modeIdentity: "unverified",
        freshness: "unverified",
    } as const;
}

type DiagnosticFailure =
    | "not-connected"
    | "busy"
    | "session-ended"
    | "read-failed"
    | "invalid-frame";

export function diagnosticFailure(
    error: DiagnosticFailure,
    completed = 0,
    sequence: DiagnosticSequence = "win",
) {
    return { ...diagnosticBase(sequence), completed, error };
}

// Assign arbitrary equality labels by first occurrence; no actual data or
// digest from the private transaction leaves this function's caller.
function equalityGroups(items: readonly (readonly number[])[]) {
    return items
        .map((item) =>
            String.fromCharCode(
                65 +
                    items.findIndex(
                        (first) =>
                            item.length === first.length &&
                            item.every((word, i) => word === first[i]),
                    ),
            ),
        )
        .join("");
}

/** Fixed read-only diagnostic, not a general raw report interface. */
export async function diagnoseKeymapReads(
    device: HIDDevice,
    signal: AbortSignal,
    sequence: DiagnosticSequence = "win",
) {
    const summary = diagnosticBase(sequence);
    const fail = (error: DiagnosticFailure, completed = 0) => ({
        ...summary,
        completed,
        error,
    });
    if (signal.aborted) return fail("session-ended");
    if (owners.has(device)) return fail("busy");

    let owner: Owner;
    try {
        owner = acquire(device);
    } catch {
        return fail("session-ended");
    }
    const active = () => {
        try {
            if (signal.aborted) return false;
            checkDevice(device);
            checkOwner(device, owner);
            return true;
        } catch {
            return false;
        }
    };
    const payloads: number[][] = [];
    const headers: number[][] = [];
    try {
        for (const mode of summary.requestOrder) {
            if (!active()) return fail("session-ended", payloads.length);
            let invalidFrame = false;
            try {
                const channels = await openChannels(device, owner);
                let words: number[];
                let header: number[];
                try {
                    if (!active())
                        return fail("session-ended", payloads.length);
                    await channels.sendRequestReport(
                        buildGetKeymapRequest(descriptor, mode),
                    );
                    if (!active())
                        return fail("session-ended", payloads.length);
                    const report = await channels.receiveDataReport(
                        DATA_REPORT_ID,
                        MAX_REPORT_SIZE,
                    );
                    if (!active())
                        return fail("session-ended", payloads.length);
                    invalidFrame = true;
                    words = parseKeymapReport(report);
                    header = [...report.subarray(1, 8)];
                    invalidFrame = false;
                } finally {
                    await channels.close();
                }
                if (!active()) return fail("session-ended", payloads.length);
                payloads.push(words);
                headers.push(header);
            } catch {
                return fail(
                    !active()
                        ? "session-ended"
                        : invalidFrame
                          ? "invalid-frame"
                          : "read-failed",
                    payloads.length,
                );
            }
        }
        return {
            ...summary,
            completed: payloads.length,
            frame: "valid",
            payloadGroups: equalityGroups(payloads),
            headerGroups: equalityGroups(headers),
            varyingHeaderOffsets: headers[0]!.flatMap((byte, i) =>
                headers.every((header) => header[i] === byte) ? [] : [i + 1],
            ),
        } as const;
    } finally {
        release(device, owner);
    }
}
