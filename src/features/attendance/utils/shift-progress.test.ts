import { describe, expect, it } from "vitest";
import { istInstant } from "@/features/attendance/utils/ist";
import { shiftProgressPercent } from "@/features/attendance/utils/shift-progress";

const DAY = "2026-12-07";
const at = (time: string) => istInstant(DAY, time);

describe("shiftProgressPercent", () => {
    it("is 0 before the shift starts", () => {
        expect(shiftProgressPercent(at("09:12"), DAY)).toBe(0);
        expect(shiftProgressPercent(at("09:30"), DAY)).toBe(0);
    });

    it("is 100 at or after the shift ends", () => {
        expect(shiftProgressPercent(at("18:30"), DAY)).toBe(100);
        expect(shiftProgressPercent(at("18:38"), DAY)).toBe(100);
    });

    it("is linear within the shift window", () => {
        // 9:30 → 18:30 is 9 hours; 11:42 is 2h 12m in → 132/540 ≈ 24.44%
        expect(shiftProgressPercent(at("11:42"), DAY)).toBeCloseTo((132 / 540) * 100, 5);
        expect(shiftProgressPercent(at("14:00"), DAY)).toBeCloseTo((270 / 540) * 100, 5);
    });

    it("respects a custom shift policy", () => {
        const policy = { shiftStart: "10:00", shiftEnd: "14:00" };
        expect(shiftProgressPercent(at("09:00"), DAY, policy)).toBe(0);
        expect(shiftProgressPercent(at("12:00"), DAY, policy)).toBe(50);
        expect(shiftProgressPercent(at("15:00"), DAY, policy)).toBe(100);
    });
});
