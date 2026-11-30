import { describe, expect, it } from "vitest";
import { parseClientEnv, parseServerEnv } from "@/data/env/schema";

const validServerEnv = {
    NODE_ENV: "test",
    DATABASE_URL: "postgres://hrms:hrms@localhost:5432/hrms",
    AUTH_SECRET: "x".repeat(32),
};

describe("parseServerEnv", () => {
    it("accepts a minimal valid environment and applies defaults", () => {
        const env = parseServerEnv(validServerEnv);
        expect(env.DATABASE_URL).toBe(validServerEnv.DATABASE_URL);
        expect(env.STORAGE_DIR).toBe("./storage");
        expect(env.LLM_PROVIDER).toBe("huggingface");
    });

    it("rejects a missing DATABASE_URL", () => {
        expect(() => parseServerEnv({ ...validServerEnv, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    });

    it("rejects a non-postgres DATABASE_URL", () => {
        expect(() => parseServerEnv({ ...validServerEnv, DATABASE_URL: "mysql://x" })).toThrow(/DATABASE_URL/);
    });

    it("rejects a short AUTH_SECRET so weak secrets never reach production", () => {
        expect(() => parseServerEnv({ ...validServerEnv, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
    });

    it("does not echo secret values in the error message", () => {
        try {
            parseServerEnv({ ...validServerEnv, AUTH_SECRET: "hunter2" });
            expect.unreachable();
        } catch (error) {
            expect(String(error)).not.toContain("hunter2");
        }
    });
});

describe("parseClientEnv", () => {
    it("applies defaults for public values", () => {
        expect(parseClientEnv({}).NEXT_PUBLIC_APP_NAME).toBe("Geneza HRMS");
    });
});
