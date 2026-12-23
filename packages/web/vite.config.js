import { defineConfig } from "vite";
import { previewLicenses } from "./previewLicenses.js";

import { staticGuide } from "./static-guide/build.js";

export default defineConfig({
    // Relative base so the build works under any path / host.
    base: "./",
    plugins: [
        previewLicenses(),
        staticGuide(process.env.NUPHY_PUBLIC_BASE_URL),
    ],
    build: {
        outDir: "dist",
    },
});
