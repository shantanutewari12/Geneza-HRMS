import { describe, expect, it } from "vitest";
import {
    hrCorrectionSchema,
    monthQuerySchema,
    punchSchema,
    requestCorrectionSchema,
    reviewCorrectionSchema,
} from "@/features/attendance/schemas";

const key = "11111111-1111-4111-8111-111111111111";
const employeeId = "22222222-2222-4222-8222-222222222222";

describe("punchSchema", () => {
    it("accepts a live punch and defaults the source to WEB", () => {
        const parsed = punchSchema.parse({ kind: "IN", idempotencyKey: key });
        expect(parsed).toMatchObject({ kind: "IN", source: "WEB", deviceTime: null });
    });

    it("treats a punch without a location as an unavailable one", () => {
        expect(punchSchema.parse({ kind: "IN", idempotencyKey: key }).location).toEqual({ status: "UNAVAILABLE" });
    });

    it("accepts a shared location and a refusal, and drops unknown fields", () => {
        const shared = punchSchema.parse({
            kind: "IN",
            idempotencyKey: key,
            location: { status: "SHARED", latitude: 13.0827, longitude: 80.2707, accuracy: 18.5, altitude: 3 },
        });
        expect(shared.location).toEqual({ status: "SHARED", latitude: 13.0827, longitude: 80.2707, accuracy: 18.5 });
        expect(punchSchema.parse({ kind: "IN", idempotencyKey: key, location: { status: "DENIED" } }).location).toEqual(
            {
                status: "DENIED",
            },
        );
    });

    it("parses the device time into a Date", () => {
        const parsed = punchSchema.parse({
            kind: "OUT",
            idempotencyKey: key,
            deviceTime: "2026-12-01T04:00:00.000Z",
            source: "OFFLINE_SYNC",
        });
        expect(parsed.deviceTime).toEqual(new Date("2026-12-01T04:00:00.000Z"));
    });

    it.each([
        ["an unknown kind", { kind: "BREAK" }],
        ["a missing idempotency key", { idempotencyKey: "" }],
        ["a non-uuid idempotency key", { idempotencyKey: "abc" }],
        ["a garbage device time", { deviceTime: "yesterday" }],
        ["a client trying to claim the CORRECTION source", { source: "CORRECTION" }],
        ["a latitude off the planet", { location: { status: "SHARED", latitude: 91, longitude: 10 } }],
        ["a longitude off the planet", { location: { status: "SHARED", latitude: 10, longitude: 181 } }],
        ["a shared location without coordinates", { location: { status: "SHARED" } }],
        ["an unknown location status", { location: { status: "GUESSED" } }],
        ["a non-numeric coordinate", { location: { status: "SHARED", latitude: "12.9", longitude: 80.2 } }],
    ])("rejects %s", (_label, change) => {
        expect(punchSchema.safeParse({ kind: "IN", idempotencyKey: key, ...change }).success).toBe(false);
    });
});

describe("monthQuerySchema", () => {
    it("accepts YYYY-MM and an optional employee", () => {
        expect(monthQuerySchema.safeParse({ month: "2026-12" }).success).toBe(true);
        expect(monthQuerySchema.safeParse({ month: "2026-12", employeeId }).success).toBe(true);
    });
    it.each(["2026-13", "2026-1", "December", "2026-12-01"])("rejects the month %j", (month) => {
        expect(monthQuerySchema.safeParse({ month }).success).toBe(false);
    });
});

describe("requestCorrectionSchema", () => {
    const valid = {
        workDate: "2026-12-01",
        clockInTime: "09:30",
        clockOutTime: "18:30",
        reason: "Forgot to clock out",
    };

    it("accepts a valid correction", () => {
        expect(requestCorrectionSchema.safeParse(valid).success).toBe(true);
    });

    it.each([
        ["clock out before clock in", { clockInTime: "18:30", clockOutTime: "09:30" }],
        ["identical times", { clockInTime: "09:30", clockOutTime: "09:30" }],
        ["a malformed time", { clockInTime: "9:30am" }],
        ["an impossible time", { clockOutTime: "25:00" }],
        ["a too-short reason", { reason: "oops" }],
        ["a non-date day", { workDate: "2026-02-30" }],
    ])("rejects %s", (_label, change) => {
        expect(requestCorrectionSchema.safeParse({ ...valid, ...change }).success).toBe(false);
    });

    it("trims the reason", () => {
        expect(requestCorrectionSchema.parse({ ...valid, reason: "  Forgot to clock out  " }).reason).toBe(
            "Forgot to clock out",
        );
    });
});

describe("reviewCorrectionSchema", () => {
    const base = { correctionId: key, decision: "APPROVE" as const };
    it("does not need a note to approve, but does to reject", () => {
        expect(reviewCorrectionSchema.safeParse(base).success).toBe(true);
        expect(reviewCorrectionSchema.safeParse({ ...base, decision: "REJECT" }).success).toBe(false);
        expect(reviewCorrectionSchema.safeParse({ ...base, decision: "REJECT", note: "Not valid" }).success).toBe(true);
    });
});

describe("hrCorrectionSchema", () => {
    it("requires an employee, a day, both times and a reason", () => {
        const valid = {
            employeeId,
            workDate: "2026-12-01",
            clockInTime: "09:30",
            clockOutTime: "18:30",
            reason: "Biometric device was down",
        };
        expect(hrCorrectionSchema.safeParse(valid).success).toBe(true);
        expect(hrCorrectionSchema.safeParse({ ...valid, employeeId: "x" }).success).toBe(false);
    });
});
