import { describe, expect, it } from "vitest";
import {
    addDays,
    daysInMonth,
    istDateKey,
    istDayBounds,
    istInstant,
    istMinutesOfDay,
    istWeekday,
    monthRange,
    parseMonthKey,
} from "@/features/attendance/utils/ist";

describe("India Standard Time helpers", () => {
    it("derives the IST calendar day, not the UTC day", () => {
        // 20:00 UTC on 31 Dec is already 01:30 on 1 Jan in India.
        expect(istDateKey(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01");
        expect(istDateKey(new Date("2026-12-01T18:29:59Z"))).toBe("2026-12-01");
        expect(istDateKey(new Date("2026-12-01T18:30:00Z"))).toBe("2026-12-02");
    });

    it("reads the minute of the day in IST", () => {
        expect(istMinutesOfDay(new Date("2026-12-01T04:00:00Z"))).toBe(9 * 60 + 30);
        expect(istMinutesOfDay(new Date("2026-12-01T18:30:00Z"))).toBe(0);
    });

    it("builds instants from an IST day and time, and day bounds", () => {
        expect(istInstant("2026-12-01", "09:30").toISOString()).toBe("2026-12-01T04:00:00.000Z");
        const { start, end } = istDayBounds("2026-12-01");
        expect(start.toISOString()).toBe("2026-11-30T18:30:00.000Z");
        expect(end.toISOString()).toBe("2026-12-01T18:30:00.000Z");
    });

    it("knows the weekday and does calendar arithmetic without timezone drift", () => {
        expect(istWeekday("2026-12-01")).toBe(2); // Tuesday
        expect(istWeekday("2026-12-06")).toBe(0); // Sunday
        expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
        expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    });

    it("lists month ranges, including leap years", () => {
        expect(parseMonthKey("2026-12")).toEqual({ year: 2026, month: 12 });
        expect(parseMonthKey("2026-13")).toBeNull();
        expect(parseMonthKey("26-1")).toBeNull();
        expect(daysInMonth(2028, 2)).toBe(29);
        expect(daysInMonth(2026, 2)).toBe(28);
        expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    });
});
