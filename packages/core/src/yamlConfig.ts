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
import { SNAPSHOT_FORMAT, verifySnapshot } from "./snapshot.js";
import type { RemapEntry } from "./remapDecode.js";
import { AIR75, KeyboardDescriptor, KeyboardMode } from "./descriptors.js";
import { ConfigError } from "./errors.js";

const TOP_LEVEL = {
    win: "keys",
    mac: "mackeys",
} as const;

type ProfileSection = (typeof TOP_LEVEL)[KeyboardMode];

export interface YamlProfile {
    keys: Record<string, RemapEntry>;
    mackeys: Record<string, RemapEntry>;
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

function isRaw(entry: RemapEntry): entry is { raw: number } {
    return Object.hasOwn(entry, "raw");
}

function normalizeEntry(
    topLevelKey: string,
    keyID: string,
    value: unknown,
): RemapEntry {
    const context = `${topLevelKey}.${keyID}`;
    if (typeof value === "string") return { key: value };
    if (!isPlainObject(value)) {
        throw new ConfigError(
            `Invalid config in ${context}: expected a key name or a map.`,
        );
    }
    const raw = Object.hasOwn(value, "raw") ? value.raw : null;
    const key = Object.hasOwn(value, "key") ? value.key : null;
    const modifiers = Object.hasOwn(value, "modifiers")
        ? value.modifiers
        : null;
    if (raw != null) {
        if (
            key != null ||
            (modifiers != null &&
                !(Array.isArray(modifiers) && modifiers.length === 0))
        ) {
            throw new ConfigError(
                `Invalid config in ${context}: raw cannot be combined with a key or modifiers.`,
            );
        }
        return { raw: parseUint32(raw, context) };
    }
    if (typeof key !== "string") {
        throw new ConfigError(
            `Invalid config in ${context}: missing 'key' field.`,
        );
    }
    if (modifiers == null) return { key };
    if (!Array.isArray(modifiers)) {
        throw new ConfigError(
            `Invalid config in ${context}: modifiers is not an array.`,
        );
    }
    if (!modifiers.every((name) => typeof name === "string")) {
        throw new ConfigError(
            `Invalid config in ${context}: expected modifier names.`,
        );
    }
    return { key, modifiers: [...modifiers] };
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

function parseDocument(text: string): Record<string, unknown> {
    const config = YAML.parse(text) ?? {};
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
    return config;
}

export type Air75BracketIds = "literal" | "nupsi-legacy";

export interface ValidateOptions {
    /** Allow raw words from named device slots (default true). */
    rawOk?: boolean;
    /** Explicit interpretation of unmarked Air75 physical bracket IDs. */
    air75BracketIds?: Air75BracketIds;
}

export class AmbiguousBracketsError extends ConfigError {
    override name = "AmbiguousBracketsError";
    constructor() {
        super(
            "Choose literal or nupsi-legacy for air75BracketIds before importing bracket keys.",
        );
    }
}

function hasBrackets(section: Record<string, RemapEntry>): boolean {
    return (
        Object.hasOwn(section, "lbracket") || Object.hasOwn(section, "rbracket")
    );
}

// Old Air75 exports used rbracket for slot 68 and lbracket for 159.
// Rename inputs simultaneously, never the output code or modifier flags.
function resolveBrackets(
    descriptor: KeyboardDescriptor,
    config: Record<string, unknown>,
    sections: Record<string, RemapEntry>[],
    choice?: Air75BracketIds,
): void {
    if (descriptor.name !== AIR75.name) return;
    const marked = Object.hasOwn(config, "air75BracketIds");
    const convention = marked ? config.air75BracketIds : choice;
    if (!marked && choice === undefined) {
        if (sections.some(hasBrackets)) throw new AmbiguousBracketsError();
        return;
    }
    if (convention !== "literal" && convention !== "nupsi-legacy") {
        throw new ConfigError("Unknown air75BracketIds convention.");
    }
    if (choice !== undefined && choice !== convention) {
        throw new ConfigError("Conflicting air75BracketIds conventions.");
    }
    if (convention === "literal") return;
    for (const section of sections) {
        const lbracket = Object.hasOwn(section, "lbracket") && section.lbracket;
        const rbracket = Object.hasOwn(section, "rbracket") && section.rbracket;
        delete section.lbracket;
        delete section.rbracket;
        if (lbracket) section.rbracket = lbracket;
        if (rbracket) section.lbracket = rbracket;
    }
}

function validateSection(
    descriptor: KeyboardDescriptor,
    config: Record<string, unknown>,
    mode: KeyboardMode,
    { rawOk = true }: ValidateOptions,
): Record<string, RemapEntry> {
    const topLevelKey = TOP_LEVEL[mode];
    const keys = Object.hasOwn(config, topLevelKey)
        ? config[topLevelKey]
        : null;
    if (keys == null) return {};
    if (!isPlainObject(keys)) {
        throw new ConfigError(
            `Invalid config file: '${topLevelKey}' is not a map.`,
        );
    }
    // Allocate independent entries even when YAML aliases share input objects.
    const result: Record<string, RemapEntry> = {};
    const indices = descriptor.indicesByKeyName[mode];
    const keycodes = descriptor.keycodesByKeyName;
    const modifiersByName = descriptor.modifiersByModifierName;

    for (const [keyID, rawValue] of Object.entries(keys)) {
        if (!Object.hasOwn(indices, keyID)) {
            throw new ConfigError(
                `Invalid config in ${topLevelKey}: a key for '${keyID}' does not exist in '${
                    mode === "mac" ? "Mac" : "Windows"
                }' mode.`,
            );
        }

        const remap = normalizeEntry(topLevelKey, keyID, rawValue);

        result[keyID] = remap;
        if (isRaw(remap)) {
            if (!rawOk) {
                throw new ConfigError(
                    `Invalid config in ${topLevelKey}.${keyID}: raw configurations are not supported by the Nupsi GUI.`,
                );
            }
            continue;
        }

        if (!Object.hasOwn(keycodes, remap.key)) {
            throw new ConfigError(
                `Invalid config in ${topLevelKey}.${keyID}: a code for key '${remap.key}' was not found.`,
            );
        }

        for (const modifierName of remap.modifiers ?? []) {
            if (!Object.hasOwn(modifiersByName, modifierName)) {
                throw new ConfigError(
                    `Invalid config in ${topLevelKey}.${keyID}: Unknown modifier ${modifierName}: make sure you're not adding a direction, e.g. lalt instead of alt`,
                );
            }
        }
    }
    return result;
}

/** Validate just the selected mode, retaining the single-mode API. */
export function validateYamlKeymap(
    descriptor: KeyboardDescriptor,
    yamlString: string,
    mode: KeyboardMode,
    options: ValidateOptions = {},
): void {
    const config = parseDocument(yamlString);
    const section = validateSection(descriptor, config, mode, options);
    resolveBrackets(descriptor, config, [section], options.air75BracketIds);
}

/** Return the same validated, canonical inputs for editing and encoding. */
export function parseYamlProfile(
    descriptor: KeyboardDescriptor,
    yamlString: string,
    options: ValidateOptions = {},
): YamlProfile {
    return validateProfile(descriptor, parseDocument(yamlString), options);
}

/** Editor-only metadata: null and omitted sections never authorize an empty map. */
export function parseYamlEditorProfile(
    descriptor: KeyboardDescriptor,
    yamlString: string,
    options: ValidateOptions = {},
): { profile: YamlProfile; explicitEmpty: ProfileSection[] } {
    const document = parseDocument(yamlString);
    const profile = validateProfile(descriptor, document, options);
    const explicitEmpty = Object.values(TOP_LEVEL).filter(
        (section) =>
            Object.hasOwn(document, section) &&
            document[section] != null &&
            Object.keys(profile[section]).length === 0,
    );
    return { profile, explicitEmpty };
}

function validateProfile(
    descriptor: KeyboardDescriptor,
    config: Record<string, unknown>,
    options: ValidateOptions,
): YamlProfile {
    const keys = validateSection(descriptor, config, "win", options);
    const mackeys = validateSection(descriptor, config, "mac", options);
    resolveBrackets(
        descriptor,
        config,
        [keys, mackeys],
        options.air75BracketIds,
    );
    return { keys, mackeys };
}

/** Both local drafts and decoded device remaps use literal physical IDs. */
export function serializeAir75Profile({
    keys,
    mackeys,
}: Partial<YamlProfile>): string {
    const marker =
        (keys && hasBrackets(keys)) || (mackeys && hasBrackets(mackeys))
            ? { air75BracketIds: "literal" }
            : {};
    return YAML.stringify({
        ...marker,
        ...(keys ? { keys } : {}),
        ...(mackeys ? { mackeys } : {}),
    });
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
    const config = parseYamlProfile(descriptor, yamlString, options);
    const result = { win: [] as number[], mac: [] as number[] };

    for (const mode of ["win", "mac"] as const) {
        const topLevelKey = TOP_LEVEL[mode];
        const keymap = [...descriptor.defaultKeymap[mode]];
        const indices = descriptor.indicesByKeyName[mode];
        const section = config[topLevelKey];

        for (const [keyID, remap] of Object.entries(section)) {
            const index = indices[keyID]!;
            // Guard the descriptor's own invariant (as finalizeKeymap does for
            // aliases): an out-of-range index would grow the array with holes
            // that serialize as extra zero words and corrupt the report.
            if (
                !Number.isInteger(index) ||
                index < 0 ||
                index >= keymap.length
            ) {
                throw new ConfigError(
                    `Invalid keyboard data: index ${index} for '${keyID}' is out of range (keymap length ${keymap.length}).`,
                );
            }
            keymap[index] = encodeRemapWord(descriptor, remap);
        }

        result[mode] = keymap;
    }

    return result;
}

/** A raw-word change at a named physical position, relative to a saved snapshot. */
export interface PreviewChange {
    readonly index: number;
    readonly physicalKey: string;
    readonly before: number;
    readonly after: number;
    /** The profile omitted this slot and the selected replacement restores it. */
    readonly fromDefault?: true;
}

export type PreviewStrategy =
    "merge" | "replace-win" | "replace-mac" | "replace-both";

export class ReplacementError extends ConfigError {
    override name = "ReplacementError";
    constructor(
        readonly section: "keys" | "mackeys",
        readonly reason: "missing" | "protected",
    ) {
        super(
            reason === "missing"
                ? `Replacement requires an explicit '${section}' map.`
                : `Replacement cannot change the protected '${section}.fn' slot.`,
        );
    }
}

export class ProtectedFnError extends ConfigError {
    override name = "ProtectedFnError";
    constructor(readonly section: ProfileSection) {
        super(`The protected Fn slot in '${section}' cannot be changed.`);
    }
}

/** Offline comparison only. Replacement always names its target modes. */
export async function previewAir75Profile(
    snapshotText: string,
    profileText: string,
    {
        strategy = "merge",
        ...options
    }: ValidateOptions & {
        strategy?: PreviewStrategy;
    } = {},
): Promise<Record<KeyboardMode, PreviewChange[]>> {
    if (
        !["merge", "replace-win", "replace-mac", "replace-both"].includes(
            strategy,
        )
    ) {
        throw new ConfigError("Unknown preview strategy.");
    }
    const snapshot = await verifySnapshot(snapshotText);
    const document = parseDocument(profileText);
    const profile = validateProfile(AIR75, document, options);
    const result: Record<KeyboardMode, PreviewChange[]> = { win: [], mac: [] };
    for (const mode of ["win", "mac"] as const) {
        const replace = strategy !== "merge";
        if (
            replace &&
            strategy !== "replace-both" &&
            strategy !== `replace-${mode}`
        )
            continue;
        const section = TOP_LEVEL[mode];
        // Normalized profiles collapse absent, null and {} into {}. Only an
        // explicit map may request replacement, even for an empty profile.
        if (
            replace &&
            (!Object.hasOwn(document, section) || document[section] == null)
        ) {
            throw new ReplacementError(section, "missing");
        }
        const indices = AIR75.indicesByKeyName[mode];
        const candidates = new Map<number, PreviewChange>();
        for (const [physicalKey, remap] of Object.entries(profile[section])) {
            const index = indices[physicalKey]!;
            const before = snapshot[mode][index];
            if (before === undefined) {
                throw new ConfigError(
                    `Invalid Air75 position for '${physicalKey}'.`,
                );
            }
            const after = encodeRemapWord(AIR75, remap);
            if (index === indices.fn && after !== before) {
                throw replace
                    ? new ReplacementError(section, "protected")
                    : new ProtectedFnError(section);
            }
            const previous = candidates.get(index);
            if (previous && previous.after !== after) {
                throw new ConfigError(
                    `Conflicting Air75 entries for position ${index} in ${mode}.`,
                );
            }
            if (!previous)
                candidates.set(index, { index, physicalKey, before, after });
        }
        if (replace) {
            // Fill only named, configurable slots. Never reconstruct a whole
            // map from defaults or overwrite an explicit alias at the same index.
            for (const [physicalKey, index] of Object.entries(indices)) {
                if (index === indices.fn || candidates.has(index)) continue;
                const before = snapshot[mode][index];
                const after = AIR75.defaultKeymap[mode][index];
                if (before === undefined || after === undefined)
                    throw new ConfigError(
                        `Invalid Air75 position for '${physicalKey}'.`,
                    );
                candidates.set(index, {
                    index,
                    physicalKey,
                    before,
                    after,
                    fromDefault: true,
                });
            }
        }
        result[mode] = [...candidates.values()]
            .filter(({ before, after }) => before !== after)
            .sort((a, b) => a.index - b.index);
    }
    return result;
}

function encodeRemapWord(
    descriptor: KeyboardDescriptor,
    remap: RemapEntry,
): number {
    if (isRaw(remap)) return remap.raw;
    let code = descriptor.keycodesByKeyName[remap.key]!;
    for (const modifier of remap.modifiers ?? []) {
        code = (code | descriptor.modifiersByModifierName[modifier]!) >>> 0;
    }
    return code;
}
