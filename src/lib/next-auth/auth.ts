import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/lib/next-auth/auth.config";
import { getClientIp } from "@/lib/next-auth/client-ip";
import { authenticator } from "@/server/services/authentication";

export class RateLimitedSignin extends CredentialsSignin {
    code = "rate_limited";
}

export const { auth, handlers, signIn, signOut } = NextAuth({
    ...authConfig,
    providers: [
        Credentials({
            credentials: { email: {}, password: {} },
            async authorize(credentials, request) {
                const result = await authenticator.authenticate(credentials, { ip: getClientIp(request.headers) });
                if (!result.ok) {
                    if (result.reason === "rate_limited") throw new RateLimitedSignin();
                    return null;
                }
                return {
                    id: result.user.id,
                    email: result.user.email,
                    name: result.user.name,
                    tokenVersion: result.user.tokenVersion,
                };
            },
        }),
    ],
    callbacks: {
        ...authConfig.callbacks,
        // The JWT carries identity only. Roles and permissions are always read fresh from the database.
        jwt({ token, user }) {
            if (user?.id) {
                token.sub = user.id;
                token.tokenVersion = user.tokenVersion ?? 0;
            }
            return token;
        },
        session({ session, token }) {
            session.user.id = token.sub ?? "";
            session.user.tokenVersion = typeof token.tokenVersion === "number" ? token.tokenVersion : 0;
            return session;
        },
    },
});
