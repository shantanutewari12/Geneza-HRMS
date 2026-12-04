import type { NextConfig } from "next";

const securityHeaders = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self)" },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
    // Lets a verification build run beside a live `next dev` without clobbering its `.next` output.
    distDir: process.env.NEXT_DIST_DIR ?? ".next",
    poweredByHeader: false,
    reactStrictMode: true,
    // Keep pdfkit (and its AFM font paths) out of Turbopack so `__dirname` stays a real filesystem path.
    // mammoth / pdf-parse similarly prefer Node resolution for their native/worker deps.
    serverExternalPackages: ["pdfkit", "mammoth", "pdf-parse"],
    async headers() {
        return [
            { source: "/:path*", headers: securityHeaders },
            {
                // The service worker script must always be revalidated so updates roll out.
                source: "/sw.js",
                headers: [
                    { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
                    { key: "Content-Type", value: "application/javascript; charset=utf-8" },
                ],
            },
        ];
    },
};

export default nextConfig;
