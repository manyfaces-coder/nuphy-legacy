// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import {
    AIR75,
    HALO75,
    AmbiguousBracketsError,
    ConfigError,
    buildKeymapsFromYaml,
    parseYamlEditorProfile,
    parseYamlProfile,
    remapsFromKeymap,
    serializeAir75Profile,
    validateYamlKeymap,
} from "../src/index";

describe("YAML dictionary boundaries", () => {
    it.each([
        "constructor",
        "prototype",
        "__proto__",
        "toString",
        "valueOf",
        "hasOwnProperty",
        "unknown",
    ])("rejects %s in all three positions", (name) => {
        for (const [mode, section] of [
            ["win", "keys"],
            ["mac", "mackeys"],
        ] as const) {
            for (const line of [
                `${name}: esc`,
                `esc: ${name}`,
                `esc: {key: ${name}}`,
                `esc: {key: a, modifiers: [shift, ${name}]}`,
                `esc: {raw: 0, key: ${name}}`,
                `esc: {raw: 0, modifiers: [${name}]}`,
            ]) {
                const text = `${section}: {${line}}`;
                expect(
                    () => validateYamlKeymap(AIR75, text, mode),
                    text,
                ).toThrow(ConfigError);
                expect(() => buildKeymapsFromYaml(AIR75, text), text).toThrow(
                    ConfigError,
                );
            }
        }
    });

    it("does not trust even numeric entries inherited from a custom prototype", () => {
        const inherited = (own: Readonly<Record<string, number>>) =>
            Object.assign(Object.create({ injected: 1 }), own);
        const descriptor = {
            ...AIR75,
            indicesByKeyName: {
                ...AIR75.indicesByKeyName,
                win: inherited(AIR75.indicesByKeyName.win),
            },
            keycodesByKeyName: inherited(AIR75.keycodesByKeyName),
            modifiersByModifierName: inherited(AIR75.modifiersByModifierName),
        };
        for (const line of [
            "injected: esc",
            "esc: injected",
            "esc: {key: a, modifiers: [injected]}",
        ]) {
            expect(() =>
                buildKeymapsFromYaml(descriptor, `keys: {${line}}`),
            ).toThrow(ConfigError);
        }
        expect(
            buildKeymapsFromYaml(descriptor, "keys: {esc: none}").win[0],
        ).toBe(0);
    });

    it("preserves raw zero with empty flags and rejects conflicting named instructions", () => {
        expect(
            parseYamlProfile(AIR75, "keys: {up: {raw: 0, modifiers: []}}").keys
                .up,
        ).toEqual({ raw: 0 });
        for (const field of ["key: esc", "modifiers: [shift]"]) {
            expect(() =>
                parseYamlProfile(AIR75, `keys: {up: {raw: 0, ${field}}}`),
            ).toThrow(/raw cannot/);
        }
    });

    it("does not coerce arrays to valid keycodes or modifiers", () => {
        for (const entry of ["{key: [a]}", "{key: a, modifiers: [[shift]]}"]) {
            expect(() =>
                parseYamlProfile(AIR75, `keys: {esc: ${entry}}`),
            ).toThrow(ConfigError);
        }
    });
});

describe("Air75 profile compatibility", () => {
    it("detects an explicit empty map separately from null, omissions and migration", () => {
        expect(parseYamlEditorProfile(AIR75, "")).toEqual({
            profile: { keys: {}, mackeys: {} },
            explicitEmpty: [],
        });
        expect(
            parseYamlEditorProfile(AIR75, "keys: null\nmackeys: {}"),
        ).toEqual({
            profile: { keys: {}, mackeys: {} },
            explicitEmpty: ["mackeys"],
        });
        expect(
            parseYamlEditorProfile(AIR75, "keys: {rbracket: {raw: 0}}", {
                air75BracketIds: "nupsi-legacy",
            }),
        ).toEqual({
            profile: { keys: { lbracket: { raw: 0 } }, mackeys: {} },
            explicitEmpty: [],
        });
        expect(serializeAir75Profile({ mackeys: {} }).trim()).toBe(
            "mackeys: {}",
        );
        expect(serializeAir75Profile({}).trim()).toBe("{}");
    });

    it.each([
        "keys: {lbracket: esc}",
        "mackeys: {rbracket: {raw: 0}}",
        "model: Air75\nversion: 1\nkeys: {lbracket: a, rbracket: b}",
        "keys: {rbracket: lbracket}\nmackeys: {up: esc}",
    ])("requires an explicit choice for %s", (text) => {
        expect(() => buildKeymapsFromYaml(AIR75, text)).toThrow(
            AmbiguousBracketsError,
        );
        expect(() =>
            validateYamlKeymap(
                AIR75,
                text,
                text.startsWith("mackeys") ? "mac" : "win",
            ),
        ).toThrow(AmbiguousBracketsError);
    });

    it("keeps output-only brackets literal, with or without other metadata", () => {
        const profile = parseYamlProfile(
            AIR75,
            "model: Air75\nversion: 1\nkeys: {esc: rbracket}\nmackeys: {up: lbracket}",
        );
        const text = serializeAir75Profile(profile);
        expect(text).not.toContain("air75BracketIds");
        const maps = buildKeymapsFromYaml(AIR75, text);
        expect(maps.win[0]).toBe(0x30000000);
        expect(maps.mac[149]).toBe(0x2f000000);
        expect(() =>
            parseYamlProfile(HALO75, "keys: {rbracket: esc}"),
        ).not.toThrow();
    });

    it("distinguishes a one-sided old export from a literal profile without duplicating the entry", () => {
        const text = "keys: {rbracket: esc}";
        for (const [air75BracketIds, slot] of [
            ["literal", 159],
            ["nupsi-legacy", 68],
        ] as const) {
            const expected = [...AIR75.defaultKeymap.win];
            expected[slot] = 0x29000000;
            expect(
                buildKeymapsFromYaml(AIR75, text, { air75BracketIds }).win,
            ).toEqual(expected);
            expect(
                buildKeymapsFromYaml(
                    AIR75,
                    `air75BracketIds: ${air75BracketIds}\n${text}`,
                ).win,
            ).toEqual(expected);
        }
    });

    it("migrates a simulated old device export exactly once in both modes", () => {
        // Reproduce the 609d7c2 index table used by remapsFromKeymap.
        const old = {
            ...AIR75,
            indicesByKeyName: {
                win: {
                    ...AIR75.indicesByKeyName.win,
                    rbracket: 68,
                    lbracket: 159,
                },
                mac: {
                    ...AIR75.indicesByKeyName.mac,
                    rbracket: 68,
                    lbracket: 159,
                },
            },
        };
        const win = [...AIR75.defaultKeymap.win],
            mac = [...AIR75.defaultKeymap.mac];
        win[68] = 0x30020000;
        win[159] = 0xffffffff;
        win[78] = 0x160a0000;
        mac[68] = 0;
        mac[159] = 0x2f090000;
        const text = JSON.stringify({
            keys: remapsFromKeymap(old, win, "win"),
            mackeys: remapsFromKeymap(old, mac, "mac"),
        });
        const options = { air75BracketIds: "nupsi-legacy" } as const;
        const profile = parseYamlProfile(AIR75, text, options);
        expect(profile.keys).toEqual({
            lbracket: { key: "rbracket", modifiers: ["shift"] },
            rbracket: { raw: 0xffffffff },
            screenshot: { key: "s", modifiers: ["shift", "meta"] },
        });
        expect(profile.mackeys).toEqual({
            lbracket: { key: "none" },
            rbracket: { key: "lbracket", modifiers: ["ctrl", "meta"] },
        });
        const saved = serializeAir75Profile(profile);
        expect(saved).toContain("air75BracketIds: literal");
        expect(parseYamlProfile(AIR75, saved)).toEqual(profile);
        expect(buildKeymapsFromYaml(AIR75, text, options)).toEqual({
            win,
            mac,
        });
        expect(buildKeymapsFromYaml(AIR75, saved)).toEqual({ win, mac });
        expect(() => parseYamlProfile(AIR75, saved, options)).toThrow(
            /Conflicting/,
        );
    });

    it("migrates aliased YAML sections independently and rejects bad markers or malformed profiles", () => {
        const text = "keys: &both {lbracket: {raw: 0}}\nmackeys: *both";
        const profile = parseYamlProfile(AIR75, text, {
            air75BracketIds: "nupsi-legacy",
        });
        expect(profile.keys).toEqual({ rbracket: { raw: 0 } });
        expect(profile.mackeys).toEqual(profile.keys);
        expect(profile.mackeys.rbracket).not.toBe(profile.keys.rbracket);
        for (const marker of ["null", "unknown", "[literal]", "constructor"]) {
            expect(() =>
                parseYamlProfile(AIR75, `air75BracketIds: ${marker}\n${text}`),
            ).toThrow(/Unknown/);
        }
        expect(() =>
            parseYamlProfile(
                AIR75,
                "keys: {lbracket: a}\nmackeys: {up: constructor}",
            ),
        ).toThrow(/code for key/);
    });

    it("round-trips all 16 modifier subsets on arrows and brackets", () => {
        const flags = ["ctrl", "shift", "alt", "meta"];
        for (let bits = 0; bits < 16; bits++) {
            const modifiers = flags.filter((_, bit) => bits & (1 << bit));
            const maps = buildKeymapsFromYaml(
                AIR75,
                JSON.stringify({
                    air75BracketIds: "literal",
                    keys: { lbracket: { key: "right", modifiers } },
                    mackeys: { up: { key: "rbracket", modifiers } },
                }),
            );
            expect(maps.win[68]).toBe(0x4f000000 | (bits << 16));
            expect(maps.mac[149]).toBe(0x30000000 | (bits << 16));
            const saved = serializeAir75Profile({
                keys: remapsFromKeymap(AIR75, maps.win, "win"),
                mackeys: remapsFromKeymap(AIR75, maps.mac, "mac"),
            });
            expect(buildKeymapsFromYaml(AIR75, saved)).toEqual(maps);
        }
    });
});
