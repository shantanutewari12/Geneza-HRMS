"use client";

import { WifiOffIcon } from "lucide-react";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";

export function OfflineBanner() {
    const isOnline = useOnlineStatus();
    if (isOnline) return null;

    return (
        <div
            role="status"
            className="fixed inset-x-0 bottom-0 z-50 flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-sm font-medium text-amber-950"
        >
            <WifiOffIcon className="size-4" aria-hidden />
            You are offline. Some features are unavailable until you reconnect.
        </div>
    );
}
