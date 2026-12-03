import type { PunchLocation } from "@/features/attendance/schemas";

/** How long to wait for a fresh fix before recording the punch without one. */
export const LOCATION_TIMEOUT_MS = 10_000;

type PositionLike = { coords: { latitude: number; longitude: number; accuracy: number } };
type PositionErrorLike = { code: number };

/** The slice of the browser Geolocation API this app uses, so tests can supply a fake. */
export type GeolocationLike = {
    getCurrentPosition(
        success: (position: PositionLike) => void,
        failure: (error: PositionErrorLike) => void,
        options?: PositionOptions,
    ): void;
};

const PERMISSION_DENIED = 1;
const roundCoordinate = (value: number) => Math.round(value * 1e6) / 1e6;

export function locationFromPosition(position: PositionLike): PunchLocation {
    const { latitude, longitude, accuracy } = position.coords;
    return {
        status: "SHARED",
        latitude: roundCoordinate(latitude),
        longitude: roundCoordinate(longitude),
        accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : null,
    };
}

export function locationFromError(error: PositionErrorLike): PunchLocation {
    return error.code === PERMISSION_DENIED ? { status: "DENIED" } : { status: "UNAVAILABLE" };
}

/**
 * Asks the device where it is *right now* (never a cached position). It never rejects: a refusal, a timeout or a
 * missing API all come back as a status, because a failed lookup must not stop someone clocking in.
 */
export function captureLocation(
    geolocation: GeolocationLike | undefined = typeof navigator === "undefined" ? undefined : navigator.geolocation,
    timeoutMs = LOCATION_TIMEOUT_MS,
): Promise<PunchLocation> {
    if (!geolocation) return Promise.resolve({ status: "UNAVAILABLE" });
    return new Promise<PunchLocation>((resolve) => {
        // Some browsers never call back (for example while the permission prompt is ignored): do not wait forever.
        const timer = setTimeout(() => resolve({ status: "UNAVAILABLE" }), timeoutMs + 2_000);
        const finish = (location: PunchLocation) => {
            clearTimeout(timer);
            resolve(location);
        };
        try {
            geolocation.getCurrentPosition(
                (position) => finish(locationFromPosition(position)),
                (error) => finish(locationFromError(error)),
                { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
            );
        } catch {
            finish({ status: "UNAVAILABLE" });
        }
    });
}
