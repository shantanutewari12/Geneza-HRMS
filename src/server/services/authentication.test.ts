import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { eq } from "drizzle-orm";
import { LOCKOUT_MINUTES, MAX_LOGIN_ATTEMPTS } from "@/features/auth/constants";
import { usersTable } from "@/drizzle/schemas";
import { createRateLimiter } from "@/lib/rate-limit";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { createUser } from "@/server/database/data-store/users";
import { createAuthenticator } from "@/server/services/authentication";
import { hashPassword } from "@/server/services/password";

const PASSWORD = "Correct-Horse-9";
const META = { ip: "10.0.0.1" };

let now = new Date("2026-03-02T09:00:00Z");
const authenticator = () =>
    createAuthenticator({
        now: () => now,
        emailLimiter: createRateLimiter({ limit: 10, windowMs: 15 * 60_000, now: () => now.getTime() }),
        ipLimiter: createRateLimiter({ limit: 100, windowMs: 15 * 60_000, now: () => now.getTime() }),
    });

async function seedUser(overrides: Partial<Parameters<typeof createUser>[0]> = {}) {
    return createUser({
        email: "priya.nair@geneza.test",
        name: "Priya Nair",
        passwordHash: await hashPassword(PASSWORD),
        mustChangePassword: false,
        ...overrides,
    });
}

const getUser = async (id: string) => (await db.select().from(usersTable).where(eq(usersTable.id, id)))[0]!;

beforeEach(async () => {
    now = new Date("2026-03-02T09:00:00Z");
    await resetTestDatabase(db);
});

describe("authenticateCredentials", () => {
    it("signs in with correct credentials and records the login", async () => {
        const user = await seedUser();
        const result = await authenticator().authenticate(
            { email: "Priya.Nair@Geneza.test ", password: PASSWORD },
            META,
        );
        expect(result).toMatchObject({
            ok: true,
            user: { id: user.id, email: "priya.nair@geneza.test", name: "Priya Nair" },
        });
        expect((await getUser(user.id)).lastLoginAt).toEqual(now);
    });

    it("never returns the password hash", async () => {
        await seedUser();
        const result = await authenticator().authenticate(
            { email: "priya.nair@geneza.test", password: PASSWORD },
            META,
        );
        expect(JSON.stringify(result)).not.toContain("$2");
    });

    it("rejects a wrong password and unknown email identically", async () => {
        await seedUser();
        const auth = authenticator();
        const wrong = await auth.authenticate({ email: "priya.nair@geneza.test", password: "Wrong-Pass-1" }, META);
        const unknown = await auth.authenticate({ email: "nobody@geneza.test", password: PASSWORD }, META);
        expect(wrong).toEqual({ ok: false, reason: "invalid" });
        expect(unknown).toEqual({ ok: false, reason: "invalid" });
    });

    it("rejects malformed input without hitting the database", async () => {
        expect(await authenticator().authenticate({ email: "not-an-email", password: "x" }, META)).toEqual({
            ok: false,
            reason: "invalid",
        });
        expect(await authenticator().authenticate(null, META)).toEqual({ ok: false, reason: "invalid" });
    });

    it("rejects deactivated users even with the right password", async () => {
        const user = await seedUser();
        await db.update(usersTable).set({ isActive: false }).where(eq(usersTable.id, user.id));
        const result = await authenticator().authenticate({ email: user.email, password: PASSWORD }, META);
        expect(result).toEqual({ ok: false, reason: "invalid" });
    });

    it("locks the account after repeated failures, even for the correct password, and audits it", async () => {
        const user = await seedUser();
        const auth = authenticator();
        for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i++) {
            await auth.authenticate({ email: user.email, password: "Wrong-Pass-1" }, META);
        }
        expect((await getUser(user.id)).lockedUntil).not.toBeNull();
        expect(await auth.authenticate({ email: user.email, password: PASSWORD }, META)).toEqual({
            ok: false,
            reason: "invalid",
        });

        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "LOGIN_LOCKED" });
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({ entityId: user.id, actorUserId: null });
    });

    it("unlocks after the lockout window and resets the failure counter", async () => {
        const user = await seedUser();
        const auth = authenticator();
        for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i++) {
            await auth.authenticate({ email: user.email, password: "Wrong-Pass-1" }, META);
        }
        now = new Date(now.getTime() + (LOCKOUT_MINUTES + 1) * 60_000);
        const result = await auth.authenticate({ email: user.email, password: PASSWORD }, META);
        expect(result.ok).toBe(true);
        const refreshed = await getUser(user.id);
        expect(refreshed.failedLoginAttempts).toBe(0);
        expect(refreshed.lockedUntil).toBeNull();
    });

    it("a single failure after the lock expires does not immediately re-lock", async () => {
        const user = await seedUser();
        const auth = authenticator();
        for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i++) {
            await auth.authenticate({ email: user.email, password: "Wrong-Pass-1" }, META);
        }
        now = new Date(now.getTime() + (LOCKOUT_MINUTES + 1) * 60_000);
        await auth.authenticate({ email: user.email, password: "Wrong-Pass-1" }, META);
        const refreshed = await getUser(user.id);
        expect(refreshed.failedLoginAttempts).toBe(1);
        expect(refreshed.lockedUntil).toBeNull();
    });

    it("a successful login clears earlier failures", async () => {
        const user = await seedUser();
        const auth = authenticator();
        await auth.authenticate({ email: user.email, password: "Wrong-Pass-1" }, META);
        await auth.authenticate({ email: user.email, password: PASSWORD }, META);
        expect((await getUser(user.id)).failedLoginAttempts).toBe(0);
    });

    it("rate limits by IP + email before checking the password", async () => {
        const user = await seedUser();
        const auth = createAuthenticator({
            now: () => now,
            emailLimiter: createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now.getTime() }),
            ipLimiter: createRateLimiter({ limit: 100, windowMs: 60_000, now: () => now.getTime() }),
        });
        await auth.authenticate({ email: user.email, password: "Wrong-Pass-1" }, META);
        await auth.authenticate({ email: user.email, password: "Wrong-Pass-1" }, META);
        expect(await auth.authenticate({ email: user.email, password: PASSWORD }, META)).toEqual({
            ok: false,
            reason: "rate_limited",
        });
    });

    it("rate limits an IP spraying many different emails", async () => {
        const auth = createAuthenticator({
            now: () => now,
            emailLimiter: createRateLimiter({ limit: 100, windowMs: 60_000, now: () => now.getTime() }),
            ipLimiter: createRateLimiter({ limit: 3, windowMs: 60_000, now: () => now.getTime() }),
        });
        for (let i = 0; i < 3; i++) await auth.authenticate({ email: `u${i}@geneza.test`, password: "x" }, META);
        expect(await auth.authenticate({ email: "u9@geneza.test", password: "x" }, META)).toEqual({
            ok: false,
            reason: "rate_limited",
        });
    });
});
