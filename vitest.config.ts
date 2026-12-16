import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
    // Exercise current sources even on a clean checkout without dist/.
    resolve: {
        alias: {
            "@nuphy-legacy/core": fileURLToPath(
                new URL("./packages/core/src/index.ts", import.meta.url),
            ),
        },
    },
    test: {
        include: ["packages/*/test/**/*.test.ts"],
    },
});
