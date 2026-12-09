import NextAuth from "next-auth";
import { authConfig } from "@/lib/next-auth/auth.config";

// Optimistic gate: redirects visitors without a session cookie to /login. Real authorisation happens server-side.
export default NextAuth(authConfig).auth;

export const config = {
    // Everything except Next internals, static PWA assets, the auth endpoints and the health probe.
    matcher: [
        "/((?!_next/static|_next/image|favicon.ico|icons/|brand/|sw.js|manifest.webmanifest|offline.html|api/auth|api/health|api/bootstrap-admin).*)",
    ],
};
