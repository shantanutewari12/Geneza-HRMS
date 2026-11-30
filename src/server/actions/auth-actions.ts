"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { loginSchema, changePasswordSchema } from "@/features/auth/schemas";
import type { ActionResult } from "@/lib/actions/action-result";
import { signIn, signOut } from "@/lib/next-auth/auth";
import { secureAction } from "@/server/actions/secure";
import { changeOwnPassword } from "@/server/services/user-admin";

const GENERIC_LOGIN_ERROR = "Invalid email or password, or the account is temporarily locked.";

/** Public action (no session yet). Credentials are validated, rate limited and checked in the Credentials provider. */
export async function loginAction(rawInput: unknown): Promise<ActionResult<null>> {
    const parsed = loginSchema.safeParse(rawInput);
    if (!parsed.success) {
        return { ok: false, error: { code: "VALIDATION", message: "Enter a valid email and password." } };
    }

    // Reading headers here makes the request headers (client IP) available to the provider's authorize().
    await headers();
    try {
        const result = await signIn("credentials", { ...parsed.data, redirect: false });
        // With redirect:false NextAuth may return a URL carrying the error instead of throwing.
        if (typeof result === "string" && result.includes("error=")) {
            return { ok: false, error: { code: "UNAUTHENTICATED", message: GENERIC_LOGIN_ERROR } };
        }
        return { ok: true, data: null };
    } catch (error) {
        if (error instanceof AuthError) {
            const code = "code" in error ? String(error.code) : "";
            if (code === "rate_limited") {
                return {
                    ok: false,
                    error: { code: "RATE_LIMITED", message: "Too many attempts. Try again in a few minutes." },
                };
            }
            return { ok: false, error: { code: "UNAUTHENTICATED", message: GENERIC_LOGIN_ERROR } };
        }
        throw error;
    }
}

export async function logoutAction(): Promise<void> {
    await signOut({ redirectTo: "/login" });
}

export const changePasswordAction = secureAction({
    schema: changePasswordSchema,
    // A user on a temporary password must be able to reach this action (and only this one).
    allowWhilePasswordChangeRequired: true,
    handler: async ({ actor, input }) => {
        await changeOwnPassword({
            userId: actor.userId,
            currentPassword: input.currentPassword,
            newPassword: input.newPassword,
        });
        return null;
    },
});
