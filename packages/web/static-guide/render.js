// SPDX-License-Identifier: GPL-3.0-or-later
// Build-time only. Never import the interactive editor or its transport.
import { guideEntries } from "../src/air75GuideData.js";
import { officialManual, sections } from "../src/air75GuideSections.js";

export const locales = ["en", "ru"];
const ui = {
    en: {
        title: "NuPhy Air75 V1 shortcuts and user guide",
        summary:
            "Look up a shortcut, an indicator or a switch on the original Air75. No keyboard connection is needed.",
        description:
            "An unofficial guide to shortcuts, sleep mode, battery indicators and switches on the original NuPhy Air75 V1. Read all 24 reference cards without connecting a keyboard.",
        kind: "Keyboard reference",
        contents: "Contents",
        intro: "Original Air75 V1 only. These cards describe the keyboard’s built-in functions; nothing here changes your settings.",
        app: "Open configurator",
        home: "NuPhy Legacy configurator",
        skip: "Skip to guide",
        peer: "Русский",
        peerCard: "Эта карточка по-русски",
        permalink: "Link to card",
        warning: "Warning: resets your settings",
        source: "Source: original NuPhy Air75 Quick Guide (PDF, online)",
        notices: "Source and licenses",
        foot: "Unofficial guide. NuPhy Legacy is not affiliated with NuPhy Studio.",
    },
    ru: {
        title: "NuPhy Air75 V1 — инструкция и сочетания клавиш",
        summary:
            "Найди сочетание клавиш, значение индикатора или положение переключателя первой Air75. Подключать клавиатуру не нужно.",
        description:
            "Неофициальная инструкция к первой NuPhy Air75 V1: сочетания клавиш, спящий режим, индикаторы батареи и переключатели. Все 24 карточки доступны без подключения клавиатуры.",
        kind: "Справочник клавиатуры",
        contents: "Оглавление",
        intro: "Только для первой Air75 V1. Карточки описывают встроенные функции клавиатуры. Этот справочник не меняет настройки.",
        app: "Открыть конфигуратор",
        home: "Конфигуратор NuPhy Legacy",
        skip: "Перейти к справочнику",
        peer: "English",
        peerCard: "This card in English",
        permalink: "Ссылка на карточку",
        warning: "Внимание: настройки будут сброшены",
        source: "Источник: оригинальная инструкция NuPhy Air75 (PDF, онлайн)",
        notices: "Исходники и лицензии",
        foot: "Неофициальная инструкция. Проект NuPhy Legacy не связан с NuPhy Studio.",
    },
};
const escape = (s) =>
    String(s).replace(
        /[&<>"']/g,
        (c) =>
            ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
            })[c],
    );

// The public base is a directory, never inferred from the current machine.
// Reject ambiguous URL parser repairs, including empty query/fragment delimiters.
export function publicBase(value) {
    if (value === undefined || value === "") return null;
    if (
        typeof value !== "string" ||
        !/^https?:\/\/[^/?#]+(?:\/[^?#]*)?$/i.test(value) ||
        /[\s\\\u0000-\u001f\u007f]/u.test(value) ||
        value.split("/")[2].includes("@")
    ) {
        throw new Error(
            "NUPHY_PUBLIC_BASE_URL must be an absolute HTTP(S) directory URL without credentials, query or fragment.",
        );
    }
    let url;
    try {
        url = new URL(value);
    } catch {
        throw new Error("Invalid NUPHY_PUBLIC_BASE_URL.");
    }
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    return url.href;
}
export const route = (lang) => `${lang}/air75-v1/`;
const peer = (lang) => (lang === "en" ? "ru" : "en");
const local = (lang) => "../../" + route(lang) + "index.html";
const at = (path, base) => escape(new URL(path, base).href);

function metadata(lang, base) {
    if (!base) return "";
    return `<link rel="canonical" href="${at(route(lang), base)}">
${locales.map((l) => `<link rel="alternate" hreflang="${l}" href="${at(route(l), base)}">`).join("\n")}`;
}

export function sitemap(base) {
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["", ...locales.map(route)].map((path) => `  <url><loc>${at(path, base)}</loc></url>`).join("\n")}
</urlset>
`;
}

function card(entry, lang) {
    const u = ui[lang],
        other = peer(lang),
        title = escape(entry[lang].title),
        id = escape(entry.id);
    const hash = "#" + escape(encodeURIComponent(entry.id));
    return `<article id="${id}" tabindex="-1">
<h3>${title}</h3>
${entry.keys || entry.mode ? `<p class="controls">${entry.keys ? `<kbd>${escape(entry.keys)}</kbd>` : ""}${entry.mode ? `<span class="mode">${escape(entry.mode)}</span>` : ""}</p>` : ""}
${entry.risk === "destructive" ? `<strong class="warning">${escape(u.warning)}</strong>` : ""}
<p>${escape(entry[lang].description)}</p>
<div class="card-links"><a href="${hash}">${escape(u.permalink)}<span class="sr-only">: ${title}</span></a>
<a href="${local(other)}${hash}" hreflang="${other}" lang="${other}">${escape(u.peerCard)}<span class="sr-only">: ${escape(entry[other].title)}</span></a></div>
</article>`;
}

export function renderGuide(lang, base = null, entries = guideEntries) {
    const u = ui[lang],
        other = peer(lang);
    const groups = sections.map(([key, en, ru]) => ({
        key: escape(key),
        label: escape(lang === "ru" ? ru : en),
        number: /^\d+$/.test(key) ? key.padStart(2, "0") : "+",
        cards: entries.filter((e) => e.section === key),
    }));
    return `<!doctype html>
<html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(u.title)} · NuPhy Legacy</title>
<meta name="description" content="${escape(u.description)}">
${metadata(lang, base)}
<link rel="icon" type="image/svg+xml" href="../../favicon.svg">
<link rel="stylesheet" href="../../guide-assets/guide.css">
<script src="../../guide-assets/location.js" defer></script>
</head><body>
<a class="skip" href="#guide">${escape(u.skip)}</a>
<header><div class="bar"><a class="brand" href="../../index.html" aria-label="${escape(u.home)}"><i aria-hidden="true"></i><b>NuPhy</b><span>Legacy</span></a>
<a class="language" id="language" href="${local(other)}" hreflang="${other}" lang="${other}">${escape(u.peer)}</a></div></header>
<main id="guide" tabindex="-1" class="wrap"><div class="hero"><p class="kicker">${escape(u.kind)}</p>
<h1>${escape(u.title)}</h1><p class="lede">${escape(u.summary)}</p></div>
<div class="layout"><nav id="contents" aria-labelledby="contents-title"><h2 id="contents-title">${escape(u.contents)}</h2><ul>
${groups.map((s) => `<li><a href="#section-${s.key}"><span class="number" aria-hidden="true">${s.number}</span>${s.label}</a></li>`).join("\n")}
</ul></nav>
<div class="sections"><p class="scope">${escape(u.intro)}</p>
${groups
    .map(
        (
            s,
        ) => `<section aria-labelledby="section-${s.key}"><h2 id="section-${s.key}" tabindex="-1"><span class="number" aria-hidden="true">${s.number}</span>${s.label}</h2>
${s.cards.map((entry) => card(entry, lang)).join("\n")}
<a class="back" href="#contents">${escape(u.contents)} ↑</a>
</section>`,
    )
    .join("\n")}
</div></div></main>
<footer class="wrap"><a href="${escape(officialManual)}">${escape(u.source)}</a><p>${escape(u.foot)}</p>
<a href="../../index.html">${escape(u.app)}</a> · <a href="../../preview-notices.html">${escape(u.notices)}</a></footer>
</body></html>
`;
}
