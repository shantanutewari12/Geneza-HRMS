/**
 * Best-effort client IP for rate limiting and audit context.
 * `x-forwarded-for` is only trustworthy behind a reverse proxy that overwrites it; deploy behind one.
 */
export function getClientIp(headers: Pick<Headers, "get">): string {
    const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
