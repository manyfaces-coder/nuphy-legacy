// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it } from "vitest";
import {
    AIR75,
    createSnapshot,
    remapsFromKeymap,
    type KeyboardMode,
    type RemapEntry,
} from "../src/index.js";
import {
    planPrivateApply,
    planPrivateRestore,
    assertPrivatePlan,
    verifyPrivateBackup,
} from "../src/privatePlan.js";
const key = AIR75.keycodesByKeyName;
async function fixture(
    mode: KeyboardMode = "mac",
    originalEnd = key.end!,
    mutate?: (win: number[], mac: number[]) => void,
) {
    const win = [...AIR75.defaultKeymap.win],
        mac = [...AIR75.defaultKeymap.mac];
    const active = mode === "mac" ? mac : win;
    active[94] = originalEnd;
    win[250] = 0xfabe1234;
    mac[251] = 0xfabecafe;
    active[3] = 0xabaeadfa;
    mutate?.(win, mac);
    const original = await createSnapshot(win, mac);
    const profile = {
        keys: remapsFromKeymap(AIR75, win, "win"),
        mackeys: remapsFromKeymap(AIR75, mac, "mac"),
    };
    return {
        win,
        mac,
        original,
        profile,
        active: mode === "mac" ? profile.mackeys : profile.keys,
        inactive: mode === "win" ? profile.mackeys : profile.keys,
        plan: () => planPrivateApply(original, mode, profile),
    };
}
for (const mode of ["mac", "win"] as const) {
    it(
        mode +
            " preserves all untouched words; other draft excluded and unmodified",
        async () => {
            const f = await fixture(mode, key.s! | 0x80000);
            f.active.end = { key: "s" };
            f.active.home = { key: "o", modifiers: ["shift", "ctrl"] };
            f.inactive.end = { key: "r" };
            const p = await f.plan();
            assertPrivatePlan(p);
            expect(p.diff).toEqual([
                {
                    key: "home",
                    index: 93,
                    before: key.home,
                    after: key.o! | 0x30000,
                },
                {
                    key: "end",
                    index: 94,
                    before: key.s! | 0x80000,
                    after: key.s,
                },
            ]);
            for (const m of ["win", "mac"] as const)
                for (let i = 0; i < 256; i++)
                    expect(p.intended[m][i]).toBe(
                        m !== mode
                            ? f[m][i]
                            : i === 93
                              ? key.o! | 0x30000
                              : i === 94
                                ? key.s
                                : f[m][i],
                    );
            expect(f.inactive.end).toEqual({ key: "r" });
            expect(
                [
                    p,
                    p.original,
                    p.intended,
                    p.diff,
                    ...p.diff,
                    p.intended.win,
                    p.intended.mac,
                ].every(Object.isFrozen),
            ).toBe(true);
            const restored = await planPrivateRestore(p, p.intended);
            expect(restored.intended).toEqual(f.original);
            expect(restored.diff[1]?.after).toBe(key.s! | 0x80000);
            await expect(
                planPrivateRestore(restored, p.original),
            ).rejects.toThrow("no-recovery");
            await expect(planPrivateRestore(p, p.original)).rejects.toThrow(
                "conflict",
            );
        },
    );
}
it("checks original and reselected file, not a sparse or user-supplied recovery plan", async () => {
    const f = await fixture();
    const text = JSON.stringify(f.original);
    expect(await verifyPrivateBackup(text, f.original)).toEqual(f.original);
    for (const bad of [
        text.replace('"win":', '"win": [],"win":'),
        text.replace('"win":', '"win" :'),
        text.replace(/"sha256":"./, '"sha256":"z'),
        "a".repeat(65537),
        text + "⬜".repeat(29000),
        "{}",
    ])
        await expect(verifyPrivateBackup(bad, f.original)).rejects.toThrow(
            "backup",
        );
    f.win[252] = 22;
    const other = await createSnapshot(f.win, f.mac);
    await expect(verifyPrivateBackup(text, other)).rejects.toThrow("backup");
    expect(() => assertPrivatePlan({ ...f.original })).toThrow("plan");
});
it("ignores an unchanged odd raw word but refuses a rewrite of that position", async () => {
    const f = await fixture();
    expect(f.active.capslock).toEqual({ raw: 0xabaeadfa });
    const none = await f.plan();
    expect(none.diff).toEqual([]);
    await expect(planPrivateRestore(none, none.original)).rejects.toThrow(
        "no-recovery",
    );
    delete f.active.capslock;
    await expect(f.plan()).rejects.toThrow("raw");
    f.active.capslock = { key: "a" };
    await expect(f.plan()).rejects.toThrow("raw");
});
it("preserves immutable capture across caller changes; separate actual default removal", async () => {
    const f = await fixture("mac", key.s! | 0x80000);
    delete f.active.end;
    const pending = f.plan();
    f.active.end = { key: "p" };
    const p = await pending;
    expect(p.diff).toEqual([
        { key: "end", index: 94, before: key.s! | 0x80000, after: key.end },
    ]);
});
it.each(["mac", "win"] as const)(
    "%s blocks selected response swaps and any edit of the left-hand mode markers",
    async (m) => {
        const f = await fixture(m);
        for (const id of ["lalt", "lmeta"]) {
            f.active[id] = { key: "a" };
            await expect(f.plan()).rejects.toThrow("markers");
            delete f.active[id];
        }
        const b = await fixture(m, key.end!, (w, mac) => {
            [w[11], mac[11]] = [mac[11]!, w[11]!];
        });
        await expect(b.plan()).rejects.toThrow("markers");
    },
);
it("rejects Fn, alt layer, malformed and ambiguous inputs, not just a display label", async () => {
    const f = await fixture();
    for (const id of ["fn", "fn_f1"]) {
        f.active[id] = { key: "s" };
        await expect(f.plan()).rejects.toThrow("protected");
        delete f.active[id];
    }
    for (const bad of [
        { raw: 42 },
        { key: "fn" },
        { key: "backlightdown" },
        { key: "a", modifiers: ["shift", "shift"] },
        { key: "unknown" },
        { key: "s", other: 1 },
        { key: "s", modifiers: ["fake"] },
    ]) {
        f.active.end = bad as RemapEntry;
        await expect(f.plan()).rejects.toThrow();
    }
    const strange = await fixture(
        "mac",
        AIR75.keycodesByKeyName.backlightdown!,
    );
    strange.active.end = { key: "s" };
    await expect(strange.plan()).rejects.toThrow();
    let invoked = false;
    Object.defineProperty(f.active, "end", {
        enumerable: true,
        get() {
            invoked = true;
            return "s";
        },
    });
    await expect(f.plan()).rejects.toThrow("profile");
    expect(invoked).toBe(false);
    await expect(
        planPrivateApply(f.original, "win", { keys: {}, mackeys: null }),
    ).rejects.toThrow("profile");
});
