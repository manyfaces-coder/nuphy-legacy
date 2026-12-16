// SPDX-License-Identifier: GPL-3.0-or-later
import { KEYMAP_WORDS, serializeKeymapWords } from "./protocol.js";
import { ConfigError } from "./errors.js";

export const SNAPSHOT_FORMAT = "nuphy-legacy-keymap";
const identity = {
    format: SNAPSHOT_FORMAT,
    version: 1,
    model: "Air75 V1",
} as const;
export type KeymapSnapshot = Readonly<
    typeof identity & {
        win: readonly number[];
        mac: readonly number[];
        sha256: string;
    }
>;

function words(value: unknown, mode: string): readonly number[] {
    if (!Array.isArray(value) || value.length !== KEYMAP_WORDS) {
        throw new ConfigError(`Expected ${KEYMAP_WORDS} words in ${mode}.`);
    }
    // Only indexed own data properties represent device slots. Never invoke
    // caller-supplied iterators, getters or inherited values.
    const copy: number[] = [];
    for (let i = 0; i < KEYMAP_WORDS; i++) {
        const word: unknown = Object.getOwnPropertyDescriptor(value, i)?.value;
        if (
            typeof word !== "number" ||
            !Number.isInteger(word) ||
            word < 0 ||
            word > 0xffffffff ||
            Object.is(word, -0)
        ) {
            throw new ConfigError(`Invalid unsigned 32-bit word in ${mode}.`);
        }
        copy.push(word);
    }
    return Object.freeze(copy);
}

/** Both maps are required. No named-key decoding or default filling. */
export async function createSnapshot(
    win: readonly number[],
    mac: readonly number[],
): Promise<KeymapSnapshot> {
    const body = {
        ...identity,
        win: words(win, "win"),
        mac: words(mac, "mac"),
    };
    const encoded = new TextEncoder().encode(JSON.stringify(body));
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    const sha256 = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
    ).join("");
    return Object.freeze({ ...body, sha256 });
}

async function validate(value: unknown): Promise<KeymapSnapshot> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new ConfigError("Expected a keymap snapshot object.");
    }
    const data = value as Partial<KeymapSnapshot>;
    const fields = ["format", "version", "model", "win", "mac", "sha256"];
    if (
        Object.keys(data).length !== fields.length ||
        !fields.every((key) => Object.hasOwn(data, key))
    ) {
        throw new ConfigError("Missing or unexpected snapshot fields.");
    }
    if (
        data.format !== identity.format ||
        data.version !== identity.version ||
        data.model !== identity.model
    ) {
        throw new ConfigError("Unsupported snapshot format, version or model.");
    }
    const snapshot = await createSnapshot(data.win!, data.mac!);
    if (snapshot.sha256 !== data.sha256)
        throw new ConfigError("Snapshot checksum mismatch.");
    return snapshot;
}

export async function serializeSnapshot(
    snapshot: KeymapSnapshot,
): Promise<string> {
    return JSON.stringify(await validate(snapshot));
}

export async function deserializeSnapshot(
    text: string,
): Promise<KeymapSnapshot> {
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        throw new ConfigError("Invalid snapshot JSON.");
    }
    const snapshot = await validate(parsed);
    // V1 uses canonical JSON to reject duplicate keys and rounded numeric literals.
    if (text.trim() !== JSON.stringify(snapshot)) {
        throw new ConfigError("Expected canonical snapshot JSON.");
    }
    return snapshot;
}

/** Offline only. Return fresh payloads without report headers or a device handle. */
export async function prepareRestore(snapshot: KeymapSnapshot) {
    return encodePayloads(await validate(snapshot));
}

function encodePayloads({ win, mac }: KeymapSnapshot) {
    const payloads = {
        win: serializeKeymapWords(win),
        mac: serializeKeymapWords(mac),
    };
    if (
        payloads.win.byteLength !== KEYMAP_WORDS * 4 ||
        payloads.mac.byteLength !== KEYMAP_WORDS * 4
    ) {
        throw new ConfigError(
            "Expected two complete 1,024-byte keymap payloads.",
        );
    }
    return payloads;
}

/** Re-import the file and compare both LE payloads with the original words. */
export async function verifySnapshot(
    text: string,
    original?: KeymapSnapshot,
): Promise<KeymapSnapshot> {
    const snapshot = await deserializeSnapshot(text);
    const payloads = encodePayloads(snapshot);
    const expected = original ? await validate(original) : snapshot;
    for (const mode of ["win", "mac"] as const) {
        const bytes = payloads[mode];
        const view = new DataView(
            bytes.buffer,
            bytes.byteOffset,
            bytes.byteLength,
        );
        if (
            expected[mode].length !== KEYMAP_WORDS ||
            !expected[mode].every(
                (word, i) => view.getUint32(i * 4, true) === word,
            )
        ) {
            throw new ConfigError(`Offline verification failed for ${mode}.`);
        }
    }
    return snapshot;
}
