type SafeRedirectOptions = {
    fallback?: string;
    /** This app's own origin. Absolute URLs on exactly this origin are reduced to their path. */
    origin?: string;
};

/**
 * Only same-site relative paths are allowed as post-login destinations, which prevents open-redirect phishing via
 * `?callbackUrl=https://evil.example`. NextAuth sends `callbackUrl` as an absolute URL, so a URL on our own origin
 * is accepted by keeping only its path.
 */
export function getSafeRedirect(
    target: string | null | undefined,
    { fallback = "/", origin }: SafeRedirectOptions = {},
) {
    if (!target) return fallback;

    let path = target;
    if (origin && path.startsWith(`${origin}/`)) path = path.slice(origin.length);

    // Control characters or backslashes can be normalised by browsers into protocol-relative URLs.
    if (/[\u0000-\u001f\\]/.test(path)) return fallback;
    if (!path.startsWith("/") || path.startsWith("//")) return fallback;
    if (path === "/login" || path.startsWith("/login?") || path.startsWith("/login/")) return fallback;
    return path;
}
