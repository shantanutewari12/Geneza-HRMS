import "server-only";
import type { Place } from "@/features/attendance/utils/place";

const DEFAULT_TIMEOUT_MS = 3_000;
/** The public OpenStreetMap service allows one request per second; stay under it. */
const MIN_INTERVAL_MS = 1_100;
const MAX_CACHED_PLACES = 2_000;

const text = (value: unknown): string | null =>
    typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/**
 * Reads a Nominatim-style reverse-geocoding response and keeps only the city, state and country. Returns null when
 * the response has none of them (open sea, an error body, an unexpected shape).
 */
export function parsePlace(payload: unknown): Place | null {
    if (typeof payload !== "object" || payload === null) return null;
    const address = (payload as { address?: unknown }).address;
    if (typeof address !== "object" || address === null) return null;
    const fields = address as Record<string, unknown>;

    const place: Place = {
        city:
            text(fields.city) ??
            text(fields.town) ??
            text(fields.village) ??
            text(fields.municipality) ??
            text(fields.state_district) ??
            text(fields.county),
        state: text(fields.state) ?? text(fields.region),
        country: text(fields.country),
    };
    return place.city || place.state || place.country ? place : null;
}

/** About 1 km: plenty to name a city, and it is all the lookup service ever learns about where someone is. */
const roundForLookup = (value: number) => Math.round(value * 100) / 100;

type ResolverOptions = {
    endpoint: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    minIntervalMs?: number;
    userAgent?: string;
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
};

/**
 * Turns coordinates into a place name. Coordinates are rounded to roughly one kilometre before they leave the
 * server, results are cached, requests are spaced out, and any failure simply means "no place": a punch must never
 * fail because a lookup service is slow or down.
 */
export function createPlaceResolver({
    endpoint,
    fetchImpl = fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    minIntervalMs = MIN_INTERVAL_MS,
    userAgent = "GenezaHRMS/1.0 (internal attendance)",
    now = Date.now,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: ResolverOptions) {
    const cache = new Map<string, Place | null>();
    let queue: Promise<unknown> = Promise.resolve();
    let lastRequestAt = Number.NEGATIVE_INFINITY;

    async function lookup(latitude: number, longitude: number): Promise<Place | null> {
        const wait = lastRequestAt + minIntervalMs - now();
        if (wait > 0) await sleep(wait);
        lastRequestAt = now();

        const url = new URL(endpoint);
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("lat", String(latitude));
        url.searchParams.set("lon", String(longitude));
        url.searchParams.set("zoom", "10");
        url.searchParams.set("addressdetails", "1");
        url.searchParams.set("accept-language", "en");

        const response = await fetchImpl(url, {
            headers: { "User-Agent": userAgent, Accept: "application/json" },
            signal: AbortSignal.timeout(timeoutMs),
            cache: "no-store",
        });
        if (!response.ok) throw new Error(`Reverse geocoding failed with status ${response.status}`);
        return parsePlace(await response.json());
    }

    return async function resolvePlace(latitude: number, longitude: number): Promise<Place | null> {
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
        const lat = roundForLookup(latitude);
        const lon = roundForLookup(longitude);
        const key = `${lat},${lon}`;
        if (cache.has(key)) return cache.get(key) ?? null;

        // One lookup at a time, so the spacing above holds even when several people punch together.
        const result = queue.then(async () => {
            if (cache.has(key)) return cache.get(key) ?? null;
            try {
                const place = await lookup(lat, lon);
                if (cache.size >= MAX_CACHED_PLACES) cache.delete(cache.keys().next().value as string);
                cache.set(key, place);
                return place;
            } catch {
                return null; // not cached: try again next time
            }
        });
        queue = result.catch(() => undefined);
        return result;
    };
}
