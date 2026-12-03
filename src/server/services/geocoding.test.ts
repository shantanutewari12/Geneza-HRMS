import { describe, expect, it, vi } from "vitest";
import { createPlaceResolver, parsePlace } from "@/server/services/geocoding";
import { formatPlace } from "@/features/attendance/utils/place";

const lucknow = {
    display_name: "Lucknow, Lucknow District, Uttar Pradesh, 226001, India",
    address: {
        city: "Lucknow",
        state_district: "Lucknow District",
        state: "Uttar Pradesh",
        postcode: "226001",
        road: "Some Road",
        country: "India",
        country_code: "in",
    },
};

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("parsePlace", () => {
    it("keeps only city, state and country", () => {
        const place = parsePlace(lucknow);
        expect(place).toEqual({ city: "Lucknow", state: "Uttar Pradesh", country: "India" });
        expect(JSON.stringify(place)).not.toMatch(/Road|226001/);
    });

    it("falls back from city to town, village and district", () => {
        expect(parsePlace({ address: { town: "Unnao", state: "Uttar Pradesh", country: "India" } })?.city).toBe(
            "Unnao",
        );
        expect(parsePlace({ address: { village: "Kakori", country: "India" } })?.city).toBe("Kakori");
        expect(parsePlace({ address: { state_district: "Lucknow District", country: "India" } })?.city).toBe(
            "Lucknow District",
        );
    });

    it("returns null for responses that name no place", () => {
        expect(parsePlace(null)).toBeNull();
        expect(parsePlace({ error: "Unable to geocode" })).toBeNull();
        expect(parsePlace({ address: {} })).toBeNull();
        expect(parsePlace({ address: { road: "Some Road" } })).toBeNull();
        expect(parsePlace("nonsense")).toBeNull();
    });
});

describe("formatPlace", () => {
    it("joins the known parts and never repeats a name", () => {
        expect(formatPlace({ city: "Lucknow", state: "Uttar Pradesh", country: "India" })).toBe(
            "Lucknow, Uttar Pradesh, India",
        );
        expect(formatPlace({ city: null, state: "Uttar Pradesh", country: "India" })).toBe("Uttar Pradesh, India");
        expect(formatPlace({ city: "Singapore", state: "Singapore", country: "Singapore" })).toBe("Singapore");
        expect(formatPlace({ city: " ", state: null, country: "" })).toBeNull();
        expect(formatPlace(null)).toBeNull();
    });
});

describe("createPlaceResolver", () => {
    const make = (fetchImpl: typeof fetch) =>
        createPlaceResolver({
            endpoint: "https://geocoder.test/reverse",
            fetchImpl,
            minIntervalMs: 0,
            sleep: async () => undefined,
        });

    it("asks for a city-level answer and sends coordinates rounded to about a kilometre", async () => {
        const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(lucknow));
        const place = await make(fetchImpl)(26.846694, 80.946166);

        expect(place).toEqual({ city: "Lucknow", state: "Uttar Pradesh", country: "India" });
        const url = new URL(String(fetchImpl.mock.calls[0]?.[0]));
        expect(url.searchParams.get("lat")).toBe("26.85");
        expect(url.searchParams.get("lon")).toBe("80.95");
        expect(url.searchParams.get("zoom")).toBe("10");
        expect(url.searchParams.get("accept-language")).toBe("en");
    });

    it("caches by the rounded position, so nearby punches cost one lookup", async () => {
        const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(lucknow));
        const resolve = make(fetchImpl);
        await resolve(26.8467, 80.9462);
        await resolve(26.8481, 80.9478);
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        await resolve(28.61, 77.21);
        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it("returns null instead of throwing when the service fails, and tries again next time", async () => {
        const fetchImpl = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(jsonResponse({}, 503))
            .mockRejectedValueOnce(new Error("network down"))
            .mockResolvedValue(jsonResponse(lucknow));
        const resolve = make(fetchImpl);
        expect(await resolve(26.85, 80.95)).toBeNull();
        expect(await resolve(26.85, 80.95)).toBeNull();
        expect(await resolve(26.85, 80.95)).toMatchObject({ city: "Lucknow" });
    });

    it("ignores coordinates that are not numbers", async () => {
        const fetchImpl = vi.fn<typeof fetch>();
        expect(await make(fetchImpl)(Number.NaN, 80)).toBeNull();
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("spaces out lookups to respect the service's rate limit", async () => {
        let clock = 0;
        const sleeps: number[] = [];
        const resolve = createPlaceResolver({
            endpoint: "https://geocoder.test/reverse",
            fetchImpl: vi.fn<typeof fetch>(async () => jsonResponse(lucknow)),
            minIntervalMs: 1_000,
            now: () => clock,
            sleep: async (ms) => {
                sleeps.push(ms);
                clock += ms;
            },
        });
        await resolve(10, 10);
        clock += 200;
        await resolve(20, 20);
        expect(sleeps).toEqual([800]);
    });
});
