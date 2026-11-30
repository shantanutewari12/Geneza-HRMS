import { describe, expect, it } from "vitest";
import { diffChanges, redactSensitive } from "@/server/services/audit-utils";

describe("redactSensitive", () => {
    it("removes secrets by key name, at any depth and in arrays", () => {
        const input = {
            name: "Priya",
            passwordHash: "$2a$12$abc",
            nested: { apiKey: "k", accessToken: "t", ok: 1 },
            list: [{ secret: "s", keep: true }],
            authSecret: "x",
        };
        expect(redactSensitive(input)).toEqual({
            name: "Priya",
            passwordHash: "[REDACTED]",
            nested: { apiKey: "[REDACTED]", accessToken: "[REDACTED]", ok: 1 },
            list: [{ secret: "[REDACTED]", keep: true }],
            authSecret: "[REDACTED]",
        });
    });

    it("does not mutate its input", () => {
        const input = { password: "p" };
        redactSensitive(input);
        expect(input.password).toBe("p");
    });

    it("keeps dates and nulls intact", () => {
        const date = new Date("2026-01-01T00:00:00Z");
        expect(redactSensitive({ at: date, none: null })).toEqual({ at: date.toISOString(), none: null });
    });
});

describe("diffChanges", () => {
    it("returns only the fields that changed, as before/after", () => {
        const result = diffChanges({ a: 1, b: 2, c: "same" }, { a: 1, b: 3, c: "same" });
        expect(result).toEqual({ before: { b: 2 }, after: { b: 3 } });
    });

    it("includes added and removed fields", () => {
        expect(diffChanges({ a: 1 }, { b: 2 })).toEqual({
            before: { a: 1, b: undefined },
            after: { a: undefined, b: 2 },
        });
    });

    it("compares arrays and objects by value", () => {
        expect(diffChanges({ roles: ["A"] }, { roles: ["A"] })).toEqual({ before: {}, after: {} });
        expect(diffChanges({ roles: ["A"] }, { roles: ["A", "B"] }).after).toEqual({ roles: ["A", "B"] });
    });

    it("redacts sensitive keys in the diff", () => {
        const result = diffChanges({ passwordHash: "old" }, { passwordHash: "new" });
        expect(JSON.stringify(result)).not.toContain("old");
        expect(JSON.stringify(result)).not.toContain("new");
        expect(result.after).toEqual({ passwordHash: "[REDACTED]" });
    });
});
