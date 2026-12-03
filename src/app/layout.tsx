import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/layout/providers";
import { PwaRegister } from "@/components/layout/pwa-register";
import { clientEnv } from "@/data/env/client";
import { cn } from "@/lib/utils";
import "./globals.css";

const geistSans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
    title: { default: clientEnv.NEXT_PUBLIC_APP_NAME, template: `%s · ${clientEnv.NEXT_PUBLIC_APP_NAME}` },
    description: "Internal HR management system for Geneza Solutions.",
    applicationName: clientEnv.NEXT_PUBLIC_APP_NAME,
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: "Geneza HRMS", statusBarStyle: "default" },
    icons: {
        icon: [
            { url: "/favicon.ico", sizes: "any" },
            { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
            { url: "/icons/favicon-96.png", sizes: "96x96", type: "image/png" },
        ],
        apple: "/icons/apple-touch-icon.png",
    },
    robots: { index: false, follow: false },
};

export const viewport: Viewport = {
    themeColor: [
        { media: "(prefers-color-scheme: light)", color: "#0095da" },
        { media: "(prefers-color-scheme: dark)", color: "#1b1d2b" },
    ],
    width: "device-width",
    initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="en" suppressHydrationWarning className={cn("font-sans", geistSans.variable, geistMono.variable)}>
            <body className="min-h-svh antialiased">
                <Providers>{children}</Providers>
                <PwaRegister />
            </body>
        </html>
    );
}
