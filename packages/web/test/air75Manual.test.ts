// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it } from "vitest";
// @ts-expect-error The guide data is inherited JavaScript.
import { guideEntries as rawEntries } from "../src/air75GuideData.js";
import {
    AIR75,
    createSnapshot,
    previewAir75Profile,
    serializeSnapshot,
} from "@nuphy-legacy/core";

// A coverage oracle independent of the data model: each row identifies a manual
// action, selector or legend, its physical chord and meaningful bilingual text.
type Entry = {
    id: string;
    section: string;
    keys?: string;
    risk?: string;
} & Record<
    "en" | "ru",
    { title: string; description: string; aliases: string[] }
>;
const guideEntries: Entry[] = rawEntries;
const actions: [string, string, string | null, RegExp, RegExp][] = [
    [
        "system-mode",
        "1",
        null,
        /left selects Windows and right selects Mac/i,
        /слева Windows, справа Mac/i,
    ],
    ["power-off", "2", null, /leftmost.*off/i, /левое.*выключ/i],
    ["wired", "2", null, /middle.*USB/i, /среднее.*USB/is],
    [
        "wireless",
        "2",
        null,
        /rightmost.*Bluetooth.*2.4 GHz/i,
        /правое.*Bluetooth.*2,4/i,
    ],
    [
        "bluetooth",
        "3",
        "Fn + 1 / 2 / 3",
        /3 seconds.*Air75 3\.0.*Air75 5\.0/i,
        /3 секунды.*Air75 3\.0.*Air75 5\.0/i,
    ],
    [
        "receiver",
        "3",
        "Fn + 4",
        /plug.*before pressing.*short press/i,
        /сначала вставь.*коротко нажми/i,
    ],
    [
        "backlight-effect",
        "4",
        "Fn + ←",
        /left arrow.*effects/i,
        /влево.*эффект/i,
    ],
    ["backlight-color", "4", "Fn + →", /right arrow.*colors/i, /вправо.*цвет/i],
    [
        "backlight-brightness",
        "4",
        "Fn + ↑ / ↓",
        /up.*brighter.*down.*dimmer/i,
        /вверх.*увелич.*вниз.*уменьш/i,
    ],
    [
        "sidelight-effect",
        "5",
        "Fn + ? + ←",
        /left arrow.*effects/i,
        /влево.*эффект/i,
    ],
    [
        "sidelight-color",
        "5",
        "Fn + ? + →",
        /right arrow.*color/i,
        /вправо.*цвет/i,
    ],
    [
        "sidelight-brightness",
        "5",
        "Fn + ? + ↑ / ↓",
        /up.*down/i,
        /вверх.*вниз/i,
    ],
    ["battery-check", "6", "Fn + |", /right/i, /прав/i],
    ["battery-indicator", "6", "Fn + ]", /battery/i, /заряд/i],
    [
        "battery-indicator-off",
        "6",
        "Fn + |",
        /same|identical/i,
        /так же|тем же|совпада/i,
    ],
    ["screenshot", "7", "✂", /selected area/i, /выбранной области/i],
    ["screenshot-mac-full", "7", "Fn + ✂", /full screen/i, /всего экрана/i],
    [
        "screenshot-win",
        "7",
        "✂",
        /Windows.*full-screen/i,
        /Windows.*всего экрана/i,
    ],
    [
        "assistant",
        "7",
        null,
        /Siri.*Fn \+ Space.*Cortana.*Win \+ C.*historical/i,
        /Siri.*Fn \+ пробел.*Cortana.*Win \+ C.*современных/i,
    ],
    [
        "sleep-off",
        "8",
        "Fn + Tab + S",
        /disable.*two pink flashes/i,
        /отключ.*две розовые вспышки/i,
    ],
    [
        "sleep-on",
        "8",
        "Fn + Tab + W",
        /enable.*two green flashes/i,
        /включ.*две зелёные вспышки/i,
    ],
    [
        "factory-reset",
        "9",
        "Fn + Tab + R",
        /can erase custom settings/i,
        /может стереть пользовательские/i,
    ],
    [
        "indicator-left",
        "indicators",
        null,
        /turquoise.*caps lock.*yellow.*wired.*blue.*bluetooth.*green.*2.4/i,
        /бирюзовый.*caps lock.*жёлтый.*по кабелю.*синий.*bluetooth.*зелёный.*2,4/i,
    ],
    [
        "indicator-right",
        "indicators",
        null,
        /red below 20%.*orange.*80%.*green above 80%.*one blue flash.*Windows.*one pink flash.*Mac/i,
        /20%.*красным.*80%.*оранжевым.*80% зелёным.*одна синяя вспышка.*Windows.*одна розовая.*Mac/i,
    ],
];
it("maps every manual action and indicator exactly once in both languages", () => {
    expect(guideEntries.map((e) => e.id).sort()).toEqual(
        actions.map((a) => a[0]).sort(),
    );
    expect(new Set(guideEntries.map((e) => e.id)).size).toBe(
        guideEntries.length,
    );
    for (const [id, section, keys, en, ru] of actions) {
        const e = guideEntries.find((e) => e.id === id)!;
        expect(e.section, id).toBe(section);
        expect(e.keys ?? null, id).toBe(keys);
        expect(e.en.description, id).toMatch(en);
        expect(e.ru.description, id).toMatch(ru);
        for (const locale of ["en", "ru"] as const) {
            expect(e[locale].title.trim(), id).not.toBe("");
            expect(e[locale].aliases.length, id).toBeGreaterThan(0);
        }
    }
    expect(
        guideEntries.filter((e) => e.risk === "destructive").map((e) => e.id),
    ).toEqual(["factory-reset"]);
});

it("keeps the RC1 Caps Lock to Esc merge at exactly one Windows row and zero Mac rows", async () => {
    const snapshot = await serializeSnapshot(
        await createSnapshot(AIR75.defaultKeymap.win, AIR75.defaultKeymap.mac),
    );
    const delta = await previewAir75Profile(snapshot, "keys: {capslock: esc}");
    expect(delta.win).toHaveLength(1);
    expect(delta.win[0]!.physicalKey).toBe("capslock");
    expect(delta.mac).toHaveLength(0);
});
