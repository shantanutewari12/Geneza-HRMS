import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
    ...nextVitals,
    ...nextTs,
    prettier,
    {
        rules: {
            "@typescript-eslint/no-explicit-any": "error",
            "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
            "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
            "no-console": ["warn", { allow: ["warn", "error"] }],
            // Avoid cross-feature relative imports: use the "@/" alias instead.
            "no-restricted-imports": [
                "error",
                { patterns: [{ group: ["../../*", "../../../*"], message: "Use the @/* import alias instead." }] },
            ],
        },
    },
    {
        // drizzle-kit loads schema files without the "@/" alias, so schemas use relative imports.
        files: ["src/drizzle/schemas/**/*.ts"],
        rules: { "no-restricted-imports": "off" },
    },
    globalIgnores([
        ".next/**",
        ".next-*/**",
        "out/**",
        "build/**",
        "coverage/**",
        "next-env.d.ts",
        "public/sw.js",
        "scripts/**",
    ]),
]);

export default eslintConfig;
