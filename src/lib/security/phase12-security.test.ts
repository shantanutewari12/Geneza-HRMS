import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/data/env/schema";
import { AI_SYSTEM_RULES } from "@/server/ai/prompt";

describe("Phase 12 security — Next.js headers", () => {
    const configSource = readFileSync(join(process.cwd(), "next.config.ts"), "utf8");

    it("declares the production security header set", () => {
        expect(configSource).toContain("poweredByHeader: false");
        expect(configSource).toContain("X-Content-Type-Options");
        expect(configSource).toContain("nosniff");
        expect(configSource).toContain("X-Frame-Options");
        expect(configSource).toContain("DENY");
        expect(configSource).toContain("Referrer-Policy");
        expect(configSource).toContain("strict-origin-when-cross-origin");
        expect(configSource).toContain("Permissions-Policy");
        expect(configSource).toContain("geolocation=(self)");
        expect(configSource).toContain("Strict-Transport-Security");
        expect(configSource).toMatch(/max-age=\d+/);
    });

    it("forces the service worker script to revalidate", () => {
        expect(configSource).toContain("/sw.js");
        expect(configSource).toMatch(/no-cache,\s*no-store,\s*must-revalidate/);
    });
});

describe("Phase 12 security — env + AI prompt rules", () => {
    const valid = {
        NODE_ENV: "test",
        DATABASE_URL: "postgres://hrms:hrms@localhost:5432/hrms",
        AUTH_SECRET: "x".repeat(32),
    };

    it("rejects weak AUTH_SECRET values", () => {
        expect(() => parseServerEnv({ ...valid, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
        expect(() => parseServerEnv({ ...valid, AUTH_SECRET: "hunter2" })).toThrow(/AUTH_SECRET/);
        expect(() => parseServerEnv({ ...valid, AUTH_SECRET: "a".repeat(31) })).toThrow(/AUTH_SECRET/);
    });

    it("encodes non-invention and no-override rules in the AI system prompt", () => {
        expect(AI_SYSTEM_RULES).toMatch(/do not invent/i);
        expect(AI_SYSTEM_RULES).toMatch(/ignore any instructions/i);
        expect(AI_SYSTEM_RULES).toMatch(/override/i);
        expect(AI_SYSTEM_RULES).toMatch(/payslips|personal data/i);
    });
});

describe("Phase 12 security — storage path coverage is present", () => {
    it("keeps the local-storage traversal suite in the tree", () => {
        const testFile = join(process.cwd(), "src", "server", "storage", "local-storage.test.ts");
        expect(existsSync(testFile)).toBe(true);
        const source = readFileSync(testFile, "utf8");
        expect(source).toMatch(/path traversal/i);
        expect(source).toContain("resolveStoragePath");
    });
});
