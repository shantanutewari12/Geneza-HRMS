import { describe, expect, it } from "vitest";
import { getSafeRedirect } from "@/features/auth/utils/safe-redirect";

describe("getSafeRedirect (open-redirect protection)", () => {
    it("keeps same-site relative paths, including query strings", () => {
        expect(getSafeRedirect("/leave?tab=history")).toBe("/leave?tab=history");
        expect(getSafeRedirect("/")).toBe("/");
    });

    it.each([
        "https://evil.example/phish",
        "//evil.example",
        "/\\evil.example",
        "javascript:alert(1)",
        "evil",
        "/\nhttps://evil.example",
        "",
    ])("falls back to the dashboard for %j", (value) => {
        expect(getSafeRedirect(value)).toBe("/");
    });

    it("falls back for missing values and never loops back to /login", () => {
        expect(getSafeRedirect(undefined)).toBe("/");
        expect(getSafeRedirect(null)).toBe("/");
        expect(getSafeRedirect("/login")).toBe("/");
        expect(getSafeRedirect("/login?callbackUrl=%2F")).toBe("/");
    });
});

describe("getSafeRedirect with absolute same-origin URLs (as sent by NextAuth)", () => {
    const origin = "http://localhost:3000";

    it("reduces a same-origin absolute URL to its path so deep links survive login", () => {
        expect(getSafeRedirect("http://localhost:3000/admin/users?page=2", { origin })).toBe("/admin/users?page=2");
        expect(getSafeRedirect("http://localhost:3000/", { origin })).toBe("/");
    });

    it.each([
        "https://evil.example/admin",
        "http://localhost:3000.evil.example/admin",
        "http://localhost:3000@evil.example/",
        "http://localhost:3000",
        "http://localhost:3000/\\evil.example",
    ])("still rejects %j", (value) => {
        expect(getSafeRedirect(value, { origin })).toBe("/");
    });

    it("rejects absolute URLs when no origin is known", () => {
        expect(getSafeRedirect("http://localhost:3000/admin")).toBe("/");
    });
});
