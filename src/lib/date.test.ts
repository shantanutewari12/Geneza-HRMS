import { describe, expect, it } from "vitest";
import {
    APP_TIME_ZONE,
    formatClockParts,
    formatDate,
    formatDateKey,
    formatDateTime,
    formatTime,
    formatTime12,
} from "@/lib/date";

describe("IST date formatting", () => {
    it("uses India Standard Time regardless of the machine's timezone", () => {
        expect(APP_TIME_ZONE).toBe("Asia/Kolkata");
        // 20:00 UTC on 1 Mar is 01:30 on 2 Mar in IST (UTC+5:30), so the calendar day also changes.
        const instant = new Date("2026-03-01T20:00:00Z");
        expect(formatDateTime(instant)).toBe("02 Mar 2026, 01:30");
        expect(formatDate(instant)).toBe("02 Mar 2026");
    });

    it("accepts ISO strings and shows a dash for empty values", () => {
        expect(formatDateTime("2026-03-01T04:30:00Z")).toBe("01 Mar 2026, 10:00");
        expect(formatDateTime(null)).toBe("—");
        expect(formatDate(undefined)).toBe("—");
    });
});

describe("clock and calendar-day formatting", () => {
    it("shows the time of day in IST", () => {
        expect(formatTime(new Date("2026-12-01T04:00:00Z"))).toBe("09:30");
        expect(formatTime("2026-12-01T18:30:00Z")).toBe("00:00");
        expect(formatTime(null)).toBe("—");
    });

    it("shows a 12-hour clock for the clock-in card", () => {
        expect(formatTime12(new Date("2026-12-01T04:00:00Z"))).toBe("9:30 AM");
        expect(formatTime12("2026-12-01T12:45:00Z")).toBe("6:15 PM");
        expect(formatTime12(null)).toBe("—");
        expect(formatClockParts(new Date("2026-12-01T04:11:07Z"))).toEqual({
            time: "9:41",
            period: "AM",
            seconds: "07",
        });
        expect(formatClockParts(new Date("2026-12-01T18:30:00Z")).time).toBe("12:00");
    });

    it("formats a calendar-day key without any timezone drift", () => {
        expect(formatDateKey("2026-12-01")).toBe("Tue, 01 Dec 2026");
        expect(formatDateKey("2026-12-31", "dd MMM")).toBe("31 Dec");
    });
});
