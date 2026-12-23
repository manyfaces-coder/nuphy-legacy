// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it } from "vitest";
import {
    AIR75,
    createSnapshot,
    remapsFromKeymap,
    serializeSnapshot,
    parseKeymapReport,
    DATA_REPORT_ID,
    serializeKeymapWords,
    type KeyboardMode,
} from "../src/index.js";
import {
    planEditorRemap,
    planEditorRestore,
    type EditorPlanInput,
} from "../src/editorRemapPlan.js";
import {
    simulateVerifiedWrite,
    type MockAir75Port,
} from "../src/mockVerifiedWrite.js";

const end = AIR75.indicesByKeyName.mac.end!;
const key = AIR75.keycodesByKeyName;
const def = AIR75.defaultKeymap.mac[end]!;
const cmdS = (key.s! | AIR75.modifiersByModifierName.meta!) >>> 0;
async function seeded(word = def, neighbours = true) {
    const mem = {
        win: [...AIR75.defaultKeymap.win],
        mac: [...AIR75.defaultKeymap.mac],
    };
    mem.mac[end] = word;
    if (neighbours) {
        mem.win[end] = (key.s! | AIR75.modifiersByModifierName.ctrl!) >>> 0;
        mem.mac[AIR75.indicesByKeyName.mac.capslock!] = key.esc!;
        mem.win[250] = 0xfabe1234;
        mem.mac[250] = 0x12345abc;
    }
    const current = async () =>
        serializeSnapshot(await createSnapshot(mem.win, mem.mac));
    const originalText = await current();
    const draft = {
        keys: remapsFromKeymap(AIR75, mem.win, "win"),
        mackeys: remapsFromKeymap(AIR75, mem.mac, "mac"),
    };
    const input: EditorPlanInput = {
        model: "Air75 V1",
        mode: "mac",
        profile: draft,
    };
    const identity = {
        model: "Air75 V1" as const,
        eligible: true,
        device: Symbol(),
        generation: Symbol(),
    };
    const sends: Uint8Array[] = [];
    const port: MockAir75Port = {
        identity: () => identity,
        read: async (mode, request) => {
            const report = new Uint8Array(1032);
            report[0] = DATA_REPORT_ID;
            report.set(serializeKeymapWords(mem[mode]), 8);
            return { ...identity, mode, request, report };
        },
        send: async (mode, report) => {
            const copy = report.slice();
            expect([...copy.subarray(0, 8)]).toEqual(
                AIR75.setKeymapHeader[mode],
            );
            mem[mode] = parseKeymapReport(copy);
            sends.push(copy);
        },
    };
    return {
        input,
        draft,
        mem,
        originalText,
        current,
        port,
        sends,
        run: (p: Awaited<ReturnType<typeof planEditorRemap>>) =>
            simulateVerifiedWrite(port, p.transaction, {
                ...identity,
                plan: p.transaction,
            }),
    };
}
it.each([
    { label: "single", word: def, out: key.s!, kind: "assign" },
    { label: "command", word: def, out: cmdS, kind: "assign" },
    { label: "default", word: cmdS, out: def, kind: "base" },
    { label: "unchanged", word: cmdS, out: cmdS, kind: "unchanged" },
])(
    "preserves every word and independently reverses the $label plan",
    async ({ label, word, out, kind }) => {
        const f = await seeded(word);
        if (label === "single") f.draft.mackeys.end = { key: "s" };
        if (label === "command")
            f.draft.mackeys.end = { key: "s", modifiers: ["meta"] };
        if (label === "default") delete f.draft.mackeys.end;
        const p = await planEditorRemap(f.originalText, f.input);
        expect(p).toMatchObject({
            index: end,
            kind,
            before: word,
            after: out,
            changedWords: label === "unchanged" ? 0 : 1,
        });
        expect(p.transaction.originalText).toBe(f.originalText);
        expect(p.transaction.intended.win).toEqual(f.mem.win);
        const mac = [...f.mem.mac];
        mac[end] = out;
        expect(p.transaction.intended.mac).toEqual(mac);
        expect(
            Object.isFrozen(p) && Object.isFrozen(p.transaction.intended.mac),
        ).toBe(true);
        const res = await f.run(p);
        expect(res.finalPairVerified).toBe(true);
        if (label === "unchanged") {
            expect(f.sends).toHaveLength(0);
            await expect(
                planEditorRestore(p, res, await f.current()),
            ).rejects.toMatchObject({ code: "no-recovery" });
            return;
        }
        expect(f.sends).toHaveLength(1);
        const rev = await planEditorRestore(p, res, await f.current());
        expect(rev).toMatchObject({
            kind: "restore-read",
            before: out,
            after: word,
            changedWords: 1,
        });
        const back = await f.run(rev);
        expect(back.finalPairVerified).toBe(true);
        expect(f.sends).toHaveLength(2);
        expect(await f.current()).toBe(f.originalText);
    },
);
it("distinguishes an empty named profile after removal from returning to the original override", async () => {
    const f = await seeded(cmdS, false);
    const original = f.draft.mackeys.end!;
    delete f.draft.mackeys.end;
    expect(f.draft).toEqual({ keys: {}, mackeys: {} });
    expect((await planEditorRemap(f.originalText, f.input)).after).toBe(def);
    f.draft.mackeys.end = original;
    expect((await planEditorRemap(f.originalText, f.input)).changedWords).toBe(
        0,
    );
});
it("copies the live editor state synchronously, before async snapshot checks", async () => {
    const f = await seeded();
    const mods = ["meta"];
    f.draft.mackeys.end = { key: "s", modifiers: mods };
    const preparing = planEditorRemap(f.originalText, f.input);
    mods.length = 0;
    f.draft.mackeys.end = { key: "a" };
    expect((await preparing).after).toBe(cmdS);
});
it.each([
    ["another mode", { keys: { end: "s" }, mackeys: { end: "s" } }, "scope"],
    [
        "other key",
        { keys: {}, mackeys: { end: "s", capslock: "esc" } },
        "scope",
    ],
    ["Fn", { keys: {}, mackeys: { fn: "esc" } }, "protected"],
    ["raw target", { keys: {}, mackeys: { end: { raw: key.s } } }, "raw"],
    ["absent Windows profile", { mackeys: { end: "s" } }, "profile"],
    [
        "third section",
        { keys: {}, mackeys: { end: "s" }, other: {} },
        "profile",
    ],
    [
        "ambiguous entry",
        { keys: {}, mackeys: { end: { raw: key.s, key: "s" } } },
        "ambiguous",
    ],
    [
        "duplicate modifiers",
        {
            keys: {},
            mackeys: { end: { key: "s", modifiers: ["ctrl", "ctrl"] } },
        },
        "ambiguous",
    ],
    [
        "unknown output",
        { keys: {}, mackeys: { end: { key: "does-not-exist" } } },
        "profile",
    ],
    ["unknown input", { keys: {}, mackeys: { constructor: "s" } }, "profile"],
] as const)(
    "rejects %s without mutating the profile",
    async (_, profile, code) => {
        const f = await seeded(def, false);
        const before = JSON.stringify(profile);
        await expect(
            planEditorRemap(f.originalText, {
                ...f.input,
                profile: profile as unknown as EditorPlanInput["profile"],
            }),
        ).rejects.toMatchObject({ code });
        expect(JSON.stringify(profile)).toBe(before);
    },
);
it("rejects unknown original in the actual target even with a named replacement", async () => {
    const f = await seeded(0xfdb54567);
    f.draft.mackeys.end = { key: "s" };
    await expect(
        planEditorRemap(f.originalText, f.input),
    ).rejects.toMatchObject({ code: "raw" });
});
it("requires the scoped model, Mac editor mode and a valid complete original", async () => {
    const f = await seeded();
    await expect(
        planEditorRemap(f.originalText, { ...f.input, model: "Another" }),
    ).rejects.toMatchObject({ code: "model" });
    await expect(
        planEditorRemap(f.originalText, { ...f.input, mode: "win" }),
    ).rejects.toMatchObject({ code: "mode" });
    await expect(planEditorRemap("{}", f.input)).rejects.toThrow();
});
it("never turns accessors into editor input", async () => {
    const f = await seeded();
    let reads = 0;
    Object.defineProperty(f.draft.mackeys, "end", {
        enumerable: true,
        get() {
            reads++;
            return { key: "s" };
        },
    });
    await expect(
        planEditorRemap(f.originalText, f.input),
    ).rejects.toMatchObject({ code: "ambiguous" });
    expect(reads).toBe(0);
});
it.each(["win", "mac"] as KeyboardMode[])(
    "refuses a reverse plan after unrelated drift in %s",
    async (mode) => {
        const f = await seeded();
        f.draft.mackeys.end = { key: "s" };
        const p = await planEditorRemap(f.originalText, f.input),
            ok = await f.run(p);
        f.mem[mode][250] = 0;
        await expect(
            planEditorRestore(p, ok, await f.current()),
        ).rejects.toMatchObject({ code: "conflict" });
        expect(f.sends).toHaveLength(1);
    },
);
it("requires the exact successful forward transaction, not just the same payload or an earlier checkpoint", async () => {
    const f = await seeded();
    f.draft.mackeys.end = { key: "s" };
    const a = await planEditorRemap(f.originalText, f.input),
        b = await planEditorRemap(f.originalText, f.input),
        ok = await f.run(a);
    const now = await f.current();
    await expect(planEditorRestore(b, ok, now)).rejects.toMatchObject({
        code: "no-recovery",
    });
    await expect(planEditorRestore({ ...a }, ok, now)).rejects.toMatchObject({
        code: "no-recovery",
    });
    await expect(
        planEditorRestore(a, { ...ok, finalPairVerified: false }, now),
    ).rejects.toMatchObject({ code: "no-recovery" });
});

it("refuses a chord whose modifier overlaps a special output code", async () => {
    const f = await seeded(def, false);
    f.draft.mackeys.end = { key: "backlightdown", modifiers: ["ctrl"] };
    await expect(
        planEditorRemap(f.originalText, f.input),
    ).rejects.toMatchObject({ code: "ambiguous" });
});
