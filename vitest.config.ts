import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [react()],
    resolve: { tsconfigPaths: true },
    test: {
        environment: "node",
        globals: false,
        setupFiles: ["./vitest.setup.ts"],
        include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
        // Component tests opt in to jsdom with a `// @vitest-environment jsdom` docblock.
        coverage: { provider: "v8", include: ["src/**/*.{ts,tsx}"] },
        alias: {
            // `server-only` throws outside React Server Components; tests run in plain Node.
            "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
        },
    },
});
