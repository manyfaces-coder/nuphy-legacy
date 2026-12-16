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
import YAML from "yaml";
import { SNAPSHOT_FORMAT } from "./snapshot.js";
import { KeyboardDescriptor, KeyboardMode } from "./descriptors.js";
import { ConfigError } from "./errors.js";

const TOP_LEVEL: Record<KeyboardMode, string> = {
    win: "keys",
    mac: "mackeys",
};

interface KeyRemap {
    key?: string;
    modifiers?: string[];
    raw?: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseUint32(value: unknown, context: string): number {
    if (
        typeof value !== "number" ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 0xffffffff
    ) {
        throw new ConfigError(
            `Invalid config in ${context}: raw value must be an integer between 0 and 0xFFFFFFFF.`,
        );
    }
    return value >>> 0;
}

function normalizeEntry(
    topLevelKey: string,
    keyID: string,
    value: unknown,
): KeyRemap {
    if (typeof value === "string") {
        return { key: value };
    }
    if (!isPlainObject(value)) {
        throw new ConfigError(
            `Invalid config in ${topLevelKey}.${keyID}: expected a key name or a map.`,
        );
    }
    const remap: KeyRemap = {};
    if (value.raw !== undefined && value.raw !== null) {
        remap.raw = parseUint32(value.raw, `${topLevelKey}.${keyID}`);
        return remap;
    }
    if (typeof value.key === "string") {
        remap.key = value.key;
    }
    if (value.modifiers !== undefined && value.modifiers !== null) {
        if (!Array.isArray(value.modifiers)) {
            throw new ConfigError(
                `Invalid config in ${topLevelKey}.${keyID}: modifiers is not an array.`,
            );
        }
        remap.modifiers = value.modifiers.map(String);
    }
    return remap;
}

// YAML aliases can share subtrees or form cycles. Visit each container once
// and count entries (including repeated references) across the whole document.
const MAX_PROFILE_ENTRIES = 16_384;

function rejectEmbeddedSnapshots(root: Record<string, unknown>): void {
    const pending: object[] = [root];
    const seen = new WeakSet<object>();
    let remaining = MAX_PROFILE_ENTRIES;
    while (pending.length) {
        const node = pending.pop()!;
        if (seen.has(node)) continue;
        seen.add(node);
        if (node instanceof Map || node instanceof Set) {
            throw new ConfigError(
                "Unsupported tagged YAML collection in profile.",
            );
        }
        // Model and version also appear on legacy profiles. The snapshot
        // discriminator or raw fields survive many incomplete exports.
        if (
            isPlainObject(node) &&
            (node.format === SNAPSHOT_FORMAT ||
                ["win", "mac", "sha256"].some((key) =>
                    Object.hasOwn(node, key),
                ))
        ) {
            throw new ConfigError("Use Check snapshot for keymap snapshots.");
        }
        for (const key in node) {
            if (!Object.hasOwn(node, key)) continue;
            if (--remaining < 0) {
                throw new ConfigError("YAML profile exceeds the entry limit.");
            }
            const child = (node as Record<string, unknown>)[key];
            if (child !== null && typeof child === "object")
                pending.push(child);
        }
    }
}

function getModeSection(
    config: unknown,
    mode: KeyboardMode,
): Record<string, unknown> | null {
    const topLevelKey = TOP_LEVEL[mode];
    if (config === null) return null; // Empty YAML document.
    if (!isPlainObject(config)) {
        throw new ConfigError("Expected a YAML profile map.");
    }
    rejectEmbeddedSnapshots(config);
    if (
        Object.keys(config).length &&
        !Object.hasOwn(config, "keys") &&
        !Object.hasOwn(config, "mackeys")
    ) {
        throw new ConfigError("Expected keys or mackeys in the YAML profile.");
    }
    const section = config[topLevelKey];
    if (section === undefined || section === null) {
        return null;
    }
    if (!isPlainObject(section)) {
        throw new ConfigError(
            `Invalid config file: '${topLevelKey}' is not a map.`,
        );
    }
    return section;
}

export interface ValidateOptions {
    /** Allow `raw:` entries (default true). Needed to round-trip on-device
     *  words the app can't name. */
    rawOk?: boolean;
}

/**
 * Validates one mode's section of a .yml profile against a keyboard.
 * Mirrors NuPhy::validateYAMLKeymap in the C++ implementation, including
 * its error messages.
 */
export function validateYamlKeymap(
    descriptor: KeyboardDescriptor,
    yamlString: string,
    mode: KeyboardMode,
    { rawOk = true }: ValidateOptions = {},
): void {
    const topLevelKey = TOP_LEVEL[mode];
    const keys = getModeSection(YAML.parse(yamlString), mode);
    if (keys === null) {
        return;
    }

    const indices = descriptor.indicesByKeyName[mode];
    const keycodes = descriptor.keycodesByKeyName;
    const modifiersByName = descriptor.modifiersByModifierName;

    for (const [keyID, rawValue] of Object.entries(keys)) {
        if (indices[keyID] === undefined) {
            throw new ConfigError(
                `Invalid config in ${topLevelKey}: a key for '${keyID}' does not exist in '${
                    mode === "mac" ? "Mac" : "Windows"
                }' mode.`,
            );
        }

        const remap = normalizeEntry(topLevelKey, keyID, rawValue);

        if (remap.raw !== undefined) {
            if (!rawOk) {
                throw new ConfigError(
                    `Invalid config in ${topLevelKey}.${keyID}: raw configurations are not supported by the Nupsi GUI.`,
                );
            }
            continue;
        }

        if (remap.key === undefined) {
            throw new ConfigError(
                `Invalid config in ${topLevelKey}.${keyID}: missing 'key' field.`,
            );
        }
        if (keycodes[remap.key] === undefined) {
            throw new ConfigError(
                `Invalid config in ${topLevelKey}.${keyID}: a code for key '${remap.key}' was not found.`,
            );
        }

        for (const modifierName of remap.modifiers ?? []) {
            if (modifiersByName[modifierName] === undefined) {
                throw new ConfigError(
                    `Invalid config in ${topLevelKey}.${keyID}: Unknown modifier ${modifierName}: make sure you're not adding a direction, e.g. lalt instead of alt`,
                );
            }
        }
    }
}

/**
 * Validates a full profile and produces the keymaps to write, one per mode,
 * starting from the keyboard's default keymap.
 */
export function buildKeymapsFromYaml(
    descriptor: KeyboardDescriptor,
    yamlString: string,
    options: ValidateOptions = {},
): { win: number[]; mac: number[] } {
    validateYamlKeymap(descriptor, yamlString, "win", options);
    validateYamlKeymap(descriptor, yamlString, "mac", options);

    const config = YAML.parse(yamlString);
    const result = { win: [] as number[], mac: [] as number[] };

    for (const mode of ["win", "mac"] as const) {
        const topLevelKey = TOP_LEVEL[mode];
        const keymap = [...descriptor.defaultKeymap[mode]];
        const indices = descriptor.indicesByKeyName[mode];
        const section = getModeSection(config, mode) ?? {};

        for (const [keyID, rawValue] of Object.entries(section)) {
            const index = indices[keyID]!;
            // Guard the descriptor's own invariant (as finalizeKeymap does for
            // aliases): an out-of-range index would grow the array with holes
            // that serialize as extra zero words and corrupt the report.
            if (index >= keymap.length) {
                throw new ConfigError(
                    `Invalid keyboard data: index ${index} for '${keyID}' is out of range (keymap length ${keymap.length}).`,
                );
            }
            const remap = normalizeEntry(topLevelKey, keyID, rawValue);

            if (remap.raw !== undefined) {
                keymap[index] = remap.raw;
                continue;
            }

            let code = descriptor.keycodesByKeyName[remap.key!]!;
            for (const modifierName of remap.modifiers ?? []) {
                code =
                    (code |
                        descriptor.modifiersByModifierName[modifierName]!) >>>
                    0;
            }
            keymap[index] = code;
        }

        result[mode] = keymap;
    }

    return result;
}
