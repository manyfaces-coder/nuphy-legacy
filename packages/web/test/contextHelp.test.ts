// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it, vi } from "vitest";
import { placement } from "../src/contextHelp.js";
import { controlHelp } from "../src/controlHelp.js";
import { privateHelp } from "../src/privateHelp.js";

vi.mock("../src/uiLanguage.js", () => ({
    language: () => "en",
    bindLanguage: vi.fn(),
}));

it("prefers below and flips above near the bottom", () => {
    const size = { width: 220, height: 60 };
    expect(
        placement(
            { left: 200, width: 40, top: 30, bottom: 60 },
            size,
            640,
            400,
        ),
    ).toEqual({ left: 110, top: 68 });
    expect(
        placement(
            { left: 200, width: 40, top: 350, bottom: 390 },
            size,
            640,
            400,
        ),
    ).toEqual({ left: 110, top: 282 });
});

it("keeps the tip inside both edges in a narrow viewport", () => {
    for (const left of [0, 140, 290]) {
        const pos = placement(
            { left, width: 30, top: 80, bottom: 112 },
            { width: 300, height: 154 },
            320,
            180,
        );
        expect(pos.left).toBeGreaterThanOrEqual(8);
        expect(pos.left + 300).toBeLessThanOrEqual(312);
        expect(pos.top).toBeGreaterThanOrEqual(8);
        expect(pos.top + 154).toBeLessThanOrEqual(172);
    }
});

it("provides bilingual copy for all states and keeps private actions separate", () => {
    for (const [selector, en, ru] of [...controlHelp, ...privateHelp]) {
        expect(selector).toBeTruthy();
        expect(en).toMatch(/[a-z]/i);
        expect(en).not.toMatch(/[а-яё]/i);
        expect(ru).toMatch(/[а-яё]/i);
    }
    expect(JSON.stringify(controlHelp)).not.toMatch(
        /#private-|#rgb-confirm|#rgb-open/,
    );
    expect(
        controlHelp.find(([key]) => key.includes(".nav-preview"))?.[1],
    ).toMatch(/JSON.*YAML/);
    expect(
        privateHelp.find(([key]) =>
            key.includes("#editor-export-snapshot"),
        )?.[1],
    ).toContain("original");
});
