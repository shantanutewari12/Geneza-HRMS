import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

describe("Phase 12 PWA — manifest + icons", () => {
    it("exposes required installable-manifest fields", () => {
        const data = manifest();
        expect(data.name).toBeTruthy();
        expect(data.short_name).toBeTruthy();
        expect(data.start_url).toBe("/");
        expect(data.display).toBe("standalone");
        expect(data.icons?.length).toBeGreaterThanOrEqual(2);
        expect(data.icons?.some((icon) => icon.sizes === "192x192")).toBe(true);
        expect(data.icons?.some((icon) => icon.sizes === "512x512")).toBe(true);
        expect(data.icons?.some((icon) => icon.purpose === "maskable")).toBe(true);
    });

    it("ships the icon files referenced by the manifest", () => {
        const data = manifest();
        for (const icon of data.icons ?? []) {
            const relative = icon.src.replace(/^\//, "");
            expect(existsSync(join(process.cwd(), "public", relative)), `missing ${icon.src}`).toBe(true);
        }
    });
});

describe("Phase 12 PWA — service worker never-cache policy", () => {
    const swSource = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");

    it("documents that authenticated HTML and private routes are never cached", () => {
        expect(swSource).toMatch(/Authenticated HTML is NEVER written to a cache/i);
        expect(swSource).toMatch(/payslips/i);
        expect(swSource).toMatch(/documents/i);
        expect(swSource).toMatch(/API routes/i);
    });

    it("only cache-firsts hashed static assets and icons", () => {
        expect(swSource).toContain("/_next/static/");
        expect(swSource).toContain("/icons/");
        // Must not put API or storage paths into the cacheable helper.
        expect(swSource).not.toMatch(/isCacheableStaticAsset[\s\S]*\/api\//);
        expect(swSource).not.toMatch(/pathname\.startsWith\("\/api/);
        expect(swSource).not.toMatch(/pathname\.startsWith\("\/documents/);
        expect(swSource).not.toMatch(/pathname\.startsWith\("\/payroll/);
    });
});
