import "server-only";
import { LOCKOUT_MINUTES, MAX_LOGIN_ATTEMPTS } from "@/features/auth/constants";
import { loginSchema } from "@/features/auth/schemas";
import { createRateLimiter } from "@/lib/rate-limit";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import {
    findUserByEmail,
    recordFailedLogin,
    recordSuccessfulLogin,
    resetLoginFailures,
} from "@/server/database/data-store/users";
import { getDummyHash, verifyPassword } from "@/server/services/password";

export type AuthenticatedUser = { id: string; email: string; name: string; tokenVersion: number };

/**
 * `invalid` deliberately covers unknown email, wrong password, deactivated and locked accounts so the response
 * never reveals which accounts exist. Only throttling is reported separately.
 */
export type AuthResult = { ok: true; user: AuthenticatedUser } | { ok: false; reason: "invalid" | "rate_limited" };

type AuthenticatorDeps = {
    now?: () => Date;
    emailLimiter?: ReturnType<typeof createRateLimiter>;
    ipLimiter?: ReturnType<typeof createRateLimiter>;
};

const WINDOW_MS = 15 * 60_000;
/** Local/dev: allow many typos without locking accounts or tripping IP/email throttles. */
const isDevLogin = process.env.NODE_ENV !== "production";

export function createAuthenticator({
    now = () => new Date(),
    // Per IP+email stops guessing against one account; per-IP stops spraying many accounts.
    emailLimiter = createRateLimiter({
        limit: isDevLogin ? 1_000 : 10,
        windowMs: WINDOW_MS,
    }),
    ipLimiter = createRateLimiter({
        limit: isDevLogin ? 2_000 : 60,
        windowMs: WINDOW_MS,
    }),
}: AuthenticatorDeps = {}) {
    return {
        async authenticate(rawInput: unknown, meta: { ip: string }): Promise<AuthResult> {
            const parsed = loginSchema.safeParse(rawInput);
            if (!parsed.success) return { ok: false, reason: "invalid" };
            const { email, password } = parsed.data;

            const emailKey = `${meta.ip}|${email}`;
            if (!ipLimiter.check(meta.ip).allowed || !emailLimiter.check(emailKey).allowed) {
                return { ok: false, reason: "rate_limited" };
            }

            let user = await findUserByEmail(email);
            // Always run a bcrypt comparison so timing does not reveal whether the account exists.
            const passwordMatches = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
            if (!user) return { ok: false, reason: "invalid" };

            const current = now();
            if (!isDevLogin && user.lockedUntil && user.lockedUntil > current) {
                return { ok: false, reason: "invalid" };
            }
            if (user.lockedUntil) {
                // Lock has expired (or we're in development): clear so a typo does not keep blocking login.
                await resetLoginFailures(user.id);
                user = { ...user, failedLoginAttempts: 0, lockedUntil: null };
            }

            if (!passwordMatches) {
                if (!isDevLogin) {
                    const { lockedNow } = await recordFailedLogin(user.id, {
                        maxAttempts: MAX_LOGIN_ATTEMPTS,
                        lockUntil: new Date(current.getTime() + LOCKOUT_MINUTES * 60_000),
                    });
                    if (lockedNow) {
                        await writeAuditLog({
                            actorUserId: null,
                            action: "LOGIN_LOCKED",
                            entityType: "user",
                            entityId: user.id,
                            context: { ip: meta.ip, reason: `${MAX_LOGIN_ATTEMPTS} failed sign-in attempts` },
                        });
                    }
                }
                return { ok: false, reason: "invalid" };
            }

            if (!user.isActive) return { ok: false, reason: "invalid" };

            await recordSuccessfulLogin(user.id, current);
            emailLimiter.reset(emailKey);
            return {
                ok: true,
                user: { id: user.id, email: user.email, name: user.name, tokenVersion: user.tokenVersion },
            };
        },
    };
}

/** Process-wide instance (limiter state lives in memory for the lifetime of the server process). */
export const authenticator = createAuthenticator();
