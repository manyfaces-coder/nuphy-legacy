import { defineConfig } from "vite";
import { previewLicenses } from "./previewLicenses.js";

export default defineConfig({
    // Relative base so the build works under any path / host.
    base: "./",
    plugins: [previewLicenses()],
    build: {
        outDir: "dist",
    },
});
