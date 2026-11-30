import type { NextAuthConfig } from "next-auth";
import { SESSION_MAX_AGE_SECONDS } from "@/features/auth/constants";

/**
 * Edge-safe part of the NextAuth config (no database, no bcrypt). Shared by the proxy and the full config.
 * The proxy check is only an optimistic redirect; every server component and action re-validates the session
 * against the database (see `getCurrentActor`).
 */
export const authConfig = {
    pages: { signIn: "/login" },
    session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS, updateAge: 30 * 60 },
    providers: [],
    callbacks: {
        authorized({ auth, request: { nextUrl } }) {
            const { pathname } = nextUrl;
            // The login page decides for itself (a stale cookie must still be able to reach it).
            if (pathname === "/login") return true;
            if (auth?.user) return true;
            if (pathname.startsWith("/api/")) {
                return Response.json({ error: "UNAUTHENTICATED" }, { status: 401 });
            }
            return false; // NextAuth redirects to /login?callbackUrl=...
        },
    },
} satisfies NextAuthConfig;
