type Entry = { count: number; resetAt: number };

type RateLimiterOptions = {
    limit: number;
    windowMs: number;
    now?: () => number;
    /** Safety cap on tracked keys; expired entries are purged first, then the oldest are dropped. */
    maxKeys?: number;
};

export type RateLimitResult = { allowed: boolean; retryAfterMs: number };

/**
 * Fixed-window, in-memory limiter. Suitable for a single app instance; if the app is scaled horizontally this
 * should be backed by a shared store (the interface will not change).
 */
export function createRateLimiter({ limit, windowMs, now = Date.now, maxKeys = 10_000 }: RateLimiterOptions) {
    const entries = new Map<string, Entry>();
    let nextPurgeAt = 0;

    function purge(current: number) {
        nextPurgeAt = current + windowMs;
        for (const [key, entry] of entries) {
            if (entry.resetAt <= current) entries.delete(key);
        }
        while (entries.size >= maxKeys) {
            const oldest = entries.keys().next().value;
            if (oldest === undefined) break;
            entries.delete(oldest);
        }
    }

    return {
        check(key: string): RateLimitResult {
            const current = now();
            if (current >= nextPurgeAt || entries.size >= maxKeys) purge(current);

            const existing = entries.get(key);
            if (!existing || existing.resetAt <= current) {
                entries.set(key, { count: 1, resetAt: current + windowMs });
                return { allowed: true, retryAfterMs: 0 };
            }
            if (existing.count >= limit) return { allowed: false, retryAfterMs: existing.resetAt - current };
            existing.count += 1;
            return { allowed: true, retryAfterMs: 0 };
        },
        reset(key: string) {
            entries.delete(key);
        },
        size() {
            return entries.size;
        },
    };
}
