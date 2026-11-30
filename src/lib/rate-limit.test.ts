import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/rate-limit";

describe("createRateLimiter", () => {
    it("allows up to the limit then blocks with a retry delay", () => {
        let now = 1_000;
        const limiter = createRateLimiter({ limit: 3, windowMs: 60_000, now: () => now });
        expect(limiter.check("k").allowed).toBe(true);
        expect(limiter.check("k").allowed).toBe(true);
        expect(limiter.check("k").allowed).toBe(true);
        const blocked = limiter.check("k");
        expect(blocked.allowed).toBe(false);
        expect(blocked.retryAfterMs).toBe(60_000);
        now += 20_000;
        expect(limiter.check("k").retryAfterMs).toBe(40_000);
    });

    it("tracks keys independently", () => {
        const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
        expect(limiter.check("a").allowed).toBe(true);
        expect(limiter.check("b").allowed).toBe(true);
        expect(limiter.check("a").allowed).toBe(false);
    });

    it("allows again once the window has passed", () => {
        let now = 0;
        const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => now });
        limiter.check("a");
        expect(limiter.check("a").allowed).toBe(false);
        now = 1001;
        expect(limiter.check("a").allowed).toBe(true);
    });

    it("can reset a key (e.g. after a successful login)", () => {
        const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
        limiter.check("a");
        limiter.reset("a");
        expect(limiter.check("a").allowed).toBe(true);
    });

    it("does not grow without bound: expired keys are purged", () => {
        let now = 0;
        const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => now, maxKeys: 1000 });
        for (let i = 0; i < 50; i++) limiter.check(`k${i}`);
        now = 5000;
        limiter.check("fresh");
        expect(limiter.size()).toBe(1);
    });
});
