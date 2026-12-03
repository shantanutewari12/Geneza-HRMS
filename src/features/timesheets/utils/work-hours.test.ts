import { describe, expect, it } from "vitest";
import {
    assertNoOverlap,
    formatClockHours,
    formatDecimalHours,
    minutesBetween,
    parseTimeToMinutes,
    rangesOverlap,
    WorkHoursError,
} from "@/features/timesheets/utils/work-hours";

describe("parseTimeToMinutes", () => {
    it("parses valid 24h times", () => {
        expect(parseTimeToMinutes("00:00")).toBe(0);
        expect(parseTimeToMinutes("09:30")).toBe(570);
        expect(parseTimeToMinutes("23:59")).toBe(23 * 60 + 59);
    });

    it("rejects invalid values", () => {
        expect(parseTimeToMinutes("9:30")).toBeNull();
        expect(parseTimeToMinutes("24:00")).toBeNull();
        expect(parseTimeToMinutes("12:60")).toBeNull();
        expect(parseTimeToMinutes("12:3")).toBeNull();
        expect(parseTimeToMinutes("")).toBeNull();
    });
});

describe("minutesBetween", () => {
    it("returns duration in minutes", () => {
        expect(minutesBetween("09:00", "17:36")).toBe(516);
        expect(minutesBetween("00:00", "00:01")).toBe(1);
        expect(minutesBetween("08:15", "08:45")).toBe(30);
    });

    it("rejects equal or reversed ranges", () => {
        expect(() => minutesBetween("09:00", "09:00")).toThrow(WorkHoursError);
        expect(() => minutesBetween("17:00", "09:00")).toThrow(WorkHoursError);
    });

    it("rejects bad format", () => {
        expect(() => minutesBetween("9:00", "10:00")).toThrow(WorkHoursError);
    });
});

describe("formatClockHours / formatDecimalHours", () => {
    it("formats clock label from minutes", () => {
        expect(formatClockHours(516)).toBe("8:36");
        expect(formatClockHours(60)).toBe("1:00");
        expect(formatClockHours(0)).toBe("0:00");
        expect(formatClockHours(90)).toBe("1:30");
    });

    it("formats decimal hours rounded to 2 places", () => {
        expect(formatDecimalHours(516)).toBe(8.6);
        expect(formatDecimalHours(90)).toBe(1.5);
        expect(formatDecimalHours(1)).toBe(0.02);
        expect(formatDecimalHours(0)).toBe(0);
    });
});

describe("rangesOverlap / assertNoOverlap", () => {
    it("detects overlapping ranges", () => {
        expect(rangesOverlap("09:00", "12:00", "11:00", "13:00")).toBe(true);
        expect(rangesOverlap("09:00", "12:00", "12:00", "13:00")).toBe(false);
        expect(rangesOverlap("09:00", "10:00", "10:00", "11:00")).toBe(false);
        expect(rangesOverlap("09:00", "12:00", "09:30", "10:00")).toBe(true);
    });

    it("assertNoOverlap ignores self by id and throws on conflict", () => {
        const existing = [
            { id: "a", fromTime: "09:00", toTime: "12:00" },
            { id: "b", fromTime: "13:00", toTime: "15:00" },
        ];
        expect(() => assertNoOverlap({ id: "a", fromTime: "09:00", toTime: "11:00" }, existing)).not.toThrow();
        expect(() => assertNoOverlap({ fromTime: "11:30", toTime: "12:30" }, existing)).toThrow(WorkHoursError);
        expect(() => assertNoOverlap({ fromTime: "15:00", toTime: "16:00" }, existing)).not.toThrow();
    });
});
