// SPDX-License-Identifier: GPL-3.0-or-later
import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { guideEntries } from "../src/air75GuideData.js";
import { publicBase, renderGuide, sitemap } from "../static-guide/render.js";

type Locale = "en" | "ru";
const languages: Locale[] = ["en", "ru"];
const origin = "https://" + ["guide", "invalid"].join(".");
const top = origin + "/nested/";
const peer = (lang: Locale) => (lang === "en" ? "ru" : "en");
function inspect(html: string, lang: Locale) {
    assert.ok(
        html.includes(`<html lang="${lang}">`),
        "wrong document language",
    );
    const articles = [
        ...html.matchAll(
            /<article\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g,
        ),
    ];
    assert.equal(articles.length, 24, "card count");
    assert.equal(
        new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])).size,
        [...html.matchAll(/\sid="([^"]+)"/g)].length,
        "duplicate fragment",
    );
    const cards = new Map(articles.map((a) => [a[1], a[2]]));
    for (const entry of guideEntries) {
        const body = cards.get(entry.id);
        assert.ok(body, "missing " + entry.id);
        assert.ok(
            body.includes(`<h3>${entry[lang].title}</h3>`),
            "wrong card language",
        );
        assert.ok(body.includes(entry[lang].description), "description");
        assert.ok(
            body.includes(
                `href="../../${peer(lang)}/air75-v1/index.html#${entry.id}"`,
            ),
            "peer",
        );
        if (entry.keys)
            assert.ok(body.includes(`<kbd>${entry.keys}</kbd>`), "shortcut");
        if (entry.mode) assert.ok(body.includes(entry.mode), "mode");
    }
    const warn =
        lang === "en"
            ? "Warning: resets your settings"
            : "Внимание: настройки будут сброшены";
    assert.ok(
        cards
            .get("factory-reset")
            ?.includes(`<strong class="warning">${warn}</strong>`),
        "missing reset warning",
    );
}

it.each(languages)(
    "ships all 24 %s cards without a script or network dependency for their contents",
    (lang) => {
        const page = renderGuide(lang);
        inspect(page, lang);
        expect(page.match(/<h1>/g)).toHaveLength(1);
        expect(page).not.toContain('rel="canonical"');
        expect(page).not.toContain('rel="alternate"');
        expect(page).toContain('href="../../index.html"');
        expect(page).toContain("NuPhy_Air75_Quick_Guide.pdf");
    },
);
it.each(languages)(
    "retains %s directory canonicals and reciprocal alternates below a configured subpath",
    (lang) => {
        const base = publicBase(origin + "/nested");
        expect(base).toBe(top);
        const page = renderGuide(lang, base);
        expect(page).toContain(
            `rel="canonical" href="${top}${lang}/air75-v1/"`,
        );
        for (const l of languages)
            expect(page).toContain(
                `rel="alternate" hreflang="${l}" href="${top}${l}/air75-v1/"`,
            );
        expect(sitemap(base).match(/<loc>[^<]*<\/loc>/g)).toEqual(
            ["", "en/air75-v1/", "ru/air75-v1/"].map(
                (p) => `<loc>${top}${p}</loc>`,
            ),
        );
    },
);
it("only accepts an explicit credential-free HTTP(S) directory", () => {
    for (const value of ["", undefined]) expect(publicBase(value)).toBeNull();
    for (const value of [
        "/nested",
        "//host",
        "ftp://host",
        "http:/host",
        "https:///host",
        "http://",
        "https://@host",
        "https://user:pass@host",
        origin + "/path?",
        origin + "/path#",
        origin + "?q=1",
        origin + "#s",
        origin + " ",
        origin + "/a\nb",
        origin + "/a\\b",
        "https://x:999999",
    ]) {
        expect(() => publicBase(value)).toThrow(/NUPHY_PUBLIC_BASE_URL/);
    }
    expect(publicBase("http://host:1234/nested")).toBe(
        "http://host:1234/nested/",
    );
});
it("encodes text and attribute values rather than interpreting markup", () => {
    const entry = structuredClone(guideEntries[0]);
    entry.en.title = 'A & B: < "quoted" >';
    entry.en.description = "Read 'A' & B";
    entry.id = 'test-and-"more"';
    const html = renderGuide("en", null, [entry]);
    expect(html).toContain("A &amp; B: &lt; &quot;quoted&quot; &gt;");
    expect(html).toContain("Read &#39;A&#39; &amp; B");
    expect(html).toContain('id="test-and-&quot;more&quot;"');
    expect(html).toContain("#test-and-%22more%22");
    expect(sitemap(publicBase(origin + "/a&b/"))).toContain("/a&amp;b/");
});
it("rejects removed cards, swapped locale content and suppressed reset warnings in temporary HTML files", () => {
    const original = renderGuide("ru");
    const changes = [
        [
            original.replace(/<article id="sleep-off"[\s\S]*?<\/article>/, ""),
            "card count",
        ],
        [
            original.replace(
                "<h3>Выключить сон</h3>",
                "<h3>Turn sleep off</h3>",
            ),
            "wrong card language",
        ],
        [
            original.replace(/<strong class="warning">[^<]*<\/strong>/, ""),
            "missing reset warning",
        ],
    ];
    const dir = mkdtempSync(join(tmpdir(), "nuphy-guide-check-"));
    try {
        changes.forEach(([changed, error], i) => {
            const file = join(dir, i + ".html");
            writeFileSync(file, changed);
            expect(() => inspect(readFileSync(file, "utf8"), "ru")).toThrow(
                error,
            );
        });
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
