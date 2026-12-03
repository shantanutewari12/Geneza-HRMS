"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PunchLocation } from "@/features/attendance/schemas";
import { captureLocation, locationFromPosition } from "@/features/attendance/utils/geolocation";

export type LocationPermission = "checking" | "unsupported" | "prompt" | "granted" | "denied";
export type SharedLocation = Extract<PunchLocation, { status: "SHARED" }>;

/** A live fix older than this is not good enough to stand in for a failed lookup at the moment of a punch. */
const MAX_FALLBACK_AGE_MS = 60_000;

/**
 * Location access for the clock-in card. It never prompts by itself: the permission is only asked for when the
 * employee taps "Enable location" or clocks in/out. Once it has been granted, a low-power watch keeps the
 * on-screen position fresh, and the punch itself always takes a new high-accuracy reading.
 */
export function useLocationAccess() {
    const [permission, setPermission] = useState<LocationPermission>("checking");
    const [live, setLive] = useState<{ location: SharedLocation; at: number } | null>(null);
    /** True when access is granted but the device could not give a position (no signal, timed out). */
    const [lookupFailed, setLookupFailed] = useState(false);
    const latest = useRef(live);

    useEffect(() => {
        latest.current = live;
    }, [live]);

    // Read the permission state (without prompting) and follow changes made in the browser's site settings.
    useEffect(() => {
        let status: PermissionStatus | null = null;
        let cancelled = false;
        void (async () => {
            if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
                setPermission("unsupported");
                return;
            }
            try {
                status = (await navigator.permissions?.query({ name: "geolocation" })) ?? null;
            } catch {
                status = null;
            }
            if (cancelled) return;
            if (!status) {
                setPermission("prompt");
                return;
            }
            const current = status;
            setPermission(current.state);
            current.onchange = () => setPermission(current.state);
        })();
        return () => {
            cancelled = true;
            if (status) status.onchange = null;
        };
    }, []);

    // While access is granted, follow the device so the card can show where it is right now.
    useEffect(() => {
        if (permission !== "granted") return;
        const watchId = navigator.geolocation.watchPosition(
            (position) => {
                const location = locationFromPosition(position);
                if (location.status === "SHARED") {
                    setLive({ location, at: Date.now() });
                    setLookupFailed(false);
                }
            },
            () => setLookupFailed(true),
            { enableHighAccuracy: false, maximumAge: 30_000, timeout: 20_000 },
        );
        return () => navigator.geolocation.clearWatch(watchId);
    }, [permission]);

    /** Asks the device for its position now (this is what triggers the browser's permission prompt). */
    const request = useCallback(async (): Promise<PunchLocation> => {
        const location = await captureLocation();
        if (location.status === "SHARED") {
            setPermission("granted");
            setLookupFailed(false);
            setLive({ location, at: Date.now() });
        } else if (location.status === "DENIED") {
            setPermission("denied");
        } else {
            setLookupFailed(true);
        }
        return location;
    }, []);

    /** The location to attach to a punch: a fresh reading, or a very recent live one if the fresh one failed. */
    const locateForPunch = useCallback(async (): Promise<PunchLocation> => {
        const location = await request();
        const recent = latest.current;
        if (location.status === "UNAVAILABLE" && recent && Date.now() - recent.at <= MAX_FALLBACK_AGE_MS) {
            return recent.location;
        }
        return location;
    }, [request]);

    return { permission, live, lookupFailed, request, locateForPunch };
}
