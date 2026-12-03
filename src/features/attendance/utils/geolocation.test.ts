import { afterEach, describe, expect, it, vi } from "vitest";
import {
    captureLocation,
    locationFromError,
    locationFromPosition,
    type GeolocationLike,
} from "@/features/attendance/utils/geolocation";

const fix = { coords: { latitude: 13.08270123456, longitude: 80.27070987, accuracy: 18.4 } };

afterEach(() => vi.useRealTimers());

describe("locationFromPosition / locationFromError", () => {
    it("keeps the coordinates to about a decimetre and rounds the accuracy", () => {
        expect(locationFromPosition(fix)).toEqual({
            status: "SHARED",
            latitude: 13.082701,
            longitude: 80.27071,
            accuracy: 18,
        });
    });

    it("drops an accuracy that is not a number", () => {
        expect(locationFromPosition({ coords: { ...fix.coords, accuracy: Number.NaN } })).toMatchObject({
            accuracy: null,
        });
    });

    it("tells a refusal apart from a failed lookup", () => {
        expect(locationFromError({ code: 1 })).toEqual({ status: "DENIED" });
        expect(locationFromError({ code: 2 })).toEqual({ status: "UNAVAILABLE" });
        expect(locationFromError({ code: 3 })).toEqual({ status: "UNAVAILABLE" });
    });
});

describe("captureLocation", () => {
    it("asks for a fresh high-accuracy fix, never a cached one", async () => {
        const getCurrentPosition = vi.fn<GeolocationLike["getCurrentPosition"]>((success) => success(fix));
        const location = await captureLocation({ getCurrentPosition });
        expect(location).toMatchObject({ status: "SHARED", latitude: 13.082701 });
        expect(getCurrentPosition.mock.calls[0]?.[2]).toMatchObject({ enableHighAccuracy: true, maximumAge: 0 });
    });

    it("reports a refused permission as DENIED instead of throwing", async () => {
        const geolocation: GeolocationLike = { getCurrentPosition: (_ok, fail) => fail({ code: 1 }) };
        await expect(captureLocation(geolocation)).resolves.toEqual({ status: "DENIED" });
    });

    it("reports a missing API or one that throws as UNAVAILABLE", async () => {
        await expect(captureLocation(undefined)).resolves.toEqual({ status: "UNAVAILABLE" });
        const broken: GeolocationLike = {
            getCurrentPosition: () => {
                throw new Error("boom");
            },
        };
        await expect(captureLocation(broken)).resolves.toEqual({ status: "UNAVAILABLE" });
    });

    it("gives up when the browser never answers", async () => {
        vi.useFakeTimers();
        const silent: GeolocationLike = { getCurrentPosition: () => undefined };
        const pending = captureLocation(silent, 1_000);
        await vi.advanceTimersByTimeAsync(3_100);
        await expect(pending).resolves.toEqual({ status: "UNAVAILABLE" });
    });
});
