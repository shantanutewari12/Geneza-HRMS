"use client";

import { useEffect } from "react";
import { OfflineBanner } from "@/components/layout/offline-banner";

/** Registers the service worker (production only, so dev HMR is never served stale) and shows offline status. */
export function PwaRegister() {
    useEffect(() => {
        if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
        navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error: unknown) => {
            console.error("Service worker registration failed", error);
        });
    }, []);

    return <OfflineBanner />;
}
