// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { locales, publicBase, renderGuide, route, sitemap } from "./render.js";

const require = createRequire(import.meta.url);
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");

function styles() {
    // file: pages must work with default browser restrictions. Embedding the
    // four small, pinned font subsets in the shared CSS avoids file-origin CORS.
    const dir = dirname(require.resolve("@fontsource/nunito/package.json"));
    const faces = [];
    for (const weight of [500, 800]) {
        for (const [subset, characters] of [
            [
                "latin",
                "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
            ],
            ["cyrillic", "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116"],
        ]) {
            const font = readFileSync(
                join(dir, "files", `nunito-${subset}-${weight}-normal.woff2`),
            ).toString("base64");
            faces.push(
                `@font-face{font-family:Nunito;font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${font}) format("woff2");unicode-range:${characters}}`,
            );
        }
    }
    return faces.join("\n") + "\n" + read("./guide.css");
}

// Narrow build plugin: no routing changes, editor scripts or new dependencies.
export function staticGuide(rawBase) {
    const base = publicBase(rawBase);
    return {
        name: "air75-static-guide",
        transformIndexHtml() {
            return base
                ? [
                      {
                          tag: "link",
                          attrs: { rel: "canonical", href: base },
                          injectTo: "head",
                      },
                  ]
                : [];
        },
        generateBundle() {
            const emit = (fileName, source) =>
                this.emitFile({ type: "asset", fileName, source });
            for (const lang of locales)
                emit(route(lang) + "index.html", renderGuide(lang, base));
            emit("guide-assets/guide.css", styles());
            emit("guide-assets/location.js", read("./location.js"));
            if (base) emit("sitemap.xml", sitemap(base));
        },
    };
}
