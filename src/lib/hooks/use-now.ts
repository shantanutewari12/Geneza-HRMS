"use client";

import { useSyncExternalStore } from "react";

/**
 * The current time, refreshed every `intervalMs`. `null` on the server and during hydration, so the first client
 * render matches the server's and no clock text ever mismatches.
 */
export function useNow(intervalMs = 1000): Date | null {
    const subscribe = (onChange: () => void) => {
        const id = setInterval(onChange, intervalMs);
        return () => clearInterval(id);
    };
    // The snapshot is a whole tick count, so it is stable between ticks (required by useSyncExternalStore).
    const tick = useSyncExternalStore(
        subscribe,
        () => Math.floor(Date.now() / intervalMs),
        () => null,
    );
    return tick === null ? null : new Date(tick * intervalMs);
}
