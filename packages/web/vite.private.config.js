// SPDX-License-Identifier: GPL-3.0-or-later
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { previewLicenses } from "./previewLicenses.js";
import { staticGuide } from "./static-guide/build.js";

const file = (name) => fileURLToPath(new URL(name, import.meta.url));
const app = file("./src/app.js");

// Resolve only these two imports from this editor: direct regular bridge
// imports elsewhere keep their original meaning. No dev-server toggle.
export default defineConfig({
    base: "./",
    plugins: [
        {
            name: "isolated-air75-private-entry",
            enforce: "pre",
            resolveId(specifier, importer) {
                if (importer !== app) return null;
                if (specifier === "./bridge.js")
                    return file("./src/privateBridge.ts");
                if (specifier === "./edition.js")
                    return file("./src/privateEdition.js");
                return null;
            },
        },
        previewLicenses(),
        staticGuide(),
        {
            name: "private-local-home-link",
            // Existing offline guide and notices link back to index.html.
            generateBundle: {
                order: "post",
                handler(_, bundle) {
                    const entry = bundle["private.html"];
                    if (!entry || entry.type !== "asset")
                        this.error("Private HTML entry missing.");
                    this.emitFile({
                        type: "asset",
                        fileName: "index.html",
                        source: entry.source,
                    });
                },
            },
        },
    ],
    build: {
        outDir: "dist-private",
        rollupOptions: { input: file("./private.html") },
    },
});
