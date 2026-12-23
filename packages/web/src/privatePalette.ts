// SPDX-License-Identifier: GPL-3.0-or-later
// 14F14A · 2026-12-23. A single storage entry binds the saved digest and image.
// Detects corruption, not a same-origin writer replacing both fields.
import { checkPalette, equalBytes } from "@nuphy-legacy/core/private-static";
const prefix = "nuphy-legacy.palette.v2.";
const legacy = "nuphy-legacy.palette.v1.";
export const paletteStorageChanged = (key: string | null) =>
    key === null || key.startsWith(prefix) || key.startsWith(legacy);
const valid = (key: string) =>
    (key.startsWith(prefix) || key.startsWith(legacy)) &&
    /^[0-9]+-[a-f0-9-]{36}$/.test(key.slice(prefix.length));

async function digest(bytes: Uint8Array) {
    const hash = await crypto.subtle.digest("SHA-256", bytes.slice());
    return Array.from(new Uint8Array(hash), (b) =>
        b.toString(16).padStart(2, "0"),
    ).join("");
}
function load(key: string) {
    if (!valid(key) || !key.startsWith(prefix)) throw Error("backup");
    const record = localStorage.getItem(key);
    if (!record || !/^[a-f0-9]{64}:[A-Za-z0-9+/]{1376}$/.test(record))
        throw Error("backup");
    const bytes = Uint8Array.from(atob(record.slice(65)), (c) =>
        c.charCodeAt(0),
    );
    checkPalette(bytes);
    return { bytes, sha256: record.slice(0, 64) };
}
export type PaletteCopy = Readonly<{ key: string; sha256: string }>;
export function verifyLocal(copy: PaletteCopy, original: Uint8Array) {
    const { bytes, sha256 } = load(copy.key);
    if (sha256 !== copy.sha256 || !equalBytes(bytes, original))
        throw Error("backup");
}
export async function retainPalette(original: Uint8Array, guard: () => void) {
    checkPalette(original);
    const bytes = original.slice();
    const sha256 = await digest(bytes);
    guard();
    const key = prefix + Date.now() + "-" + crypto.randomUUID();
    if (localStorage.getItem(key) !== null) throw Error("backup");
    localStorage.setItem(
        key,
        sha256 + ":" + btoa(String.fromCharCode(...bytes)),
    );
    const copy = { key, sha256 };
    verifyLocal(copy, original);
    return copy;
}
export function paletteBackups() {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && valid(key)) keys.push(key);
    }
    return keys.sort().map((key) => ({
        key,
        legacy: key.startsWith(legacy),
        time: Number(key.slice(prefix.length).split("-")[0]),
    }));
}
export async function exportPalette(key: string) {
    const { bytes, sha256 } = load(key);
    if ((await digest(bytes)) !== sha256) throw Error("backup");
    verifyLocal({ key, sha256 }, bytes);
    return new Blob([bytes], { type: "application/octet-stream" });
}
export function deletePalette(key: string) {
    if (!valid(key)) throw Error("backup");
    localStorage.removeItem(key);
    if (localStorage.getItem(key) !== null) throw Error("backup");
}
