import { describe, expect, it } from "vitest";
import {
    accuracyLabel,
    calendarCellLabel,
    describeDay,
    summariseLocations,
} from "@/features/attendance/utils/day-details";
import type { DayRecord } from "@/features/attendance/utils/attendance-rules";

const day = (overrides: Partial<DayRecord> = {}): DayRecord => ({
    date: "2026-12-03",
    status: "PRESENT",
    workedMinutes: 540,
    firstIn: new Date("2026-12-03T04:00:00Z"),
    lastOut: new Date("2026-12-03T13:00:00Z"),
    late: false,
    earlyDeparture: false,
    clockedIn: false,
    holidayName: null,
    leaveName: null,
    leaveDayPart: null,
    ...overrides,
});

const shared = (city: string | null, accuracyM: number | null = 20) => ({
    status: "SHARED" as const,
    city,
    state: city ? "Uttar Pradesh" : null,
    country: city ? "India" : null,
    accuracyM,
});

describe("describeDay", () => {
    it("explains each kind of day", () => {
        expect(describeDay(day()).title).toBe("Present");
        expect(describeDay(day({ status: "HALF_DAY", workedMinutes: 260 })).title).toBe("Half day");
        expect(describeDay(day({ status: "ABSENT", workedMinutes: 0 })).title).toBe("Absent");
        expect(describeDay(day({ status: "INCOMPLETE" })).title).toBe("Missing clock out");
        expect(describeDay(day({ status: "WEEKEND", workedMinutes: 0 })).title).toBe("Weekly off");
        expect(describeDay(day({ status: "HOLIDAY", holidayName: "Christmas" })).title).toBe("Christmas");
        expect(describeDay(day({ status: "PENDING", workedMinutes: 0 })).title).toBe("Not marked yet");
        expect(describeDay(day({ status: "NOT_EMPLOYED", workedMinutes: 0 })).title).toBe("Not employed");
        expect(describeDay(day({ status: "ON_LEAVE", workedMinutes: 0, leaveName: "Casual leave" })).title).toBe(
            "Casual leave",
        );
    });

    it("says someone is working while clocked in", () => {
        const working = describeDay(day({ status: "IN_PROGRESS", clockedIn: true, workedMinutes: 3 }));
        expect(working.title).toBe("Working now");
        expect(working.hint).toContain("0h 03m");
    });

    it("reports hours for worked days", () => {
        expect(describeDay(day()).hint).toBe("Worked 9h 00m");
    });
});

describe("calendarCellLabel", () => {
    it("shows hours when something was worked", () => {
        expect(calendarCellLabel(day())).toBe("9h 00m");
    });

    it("names holidays, weekly offs and absences", () => {
        expect(calendarCellLabel(day({ status: "HOLIDAY", holidayName: "Christmas", workedMinutes: 0 }))).toBe(
            "Christmas",
        );
        expect(calendarCellLabel(day({ status: "WEEKEND", workedMinutes: 0 }))).toBe("Weekly off");
        expect(calendarCellLabel(day({ status: "ON_LEAVE", workedMinutes: 0, leaveName: "Sick leave" }))).toBe(
            "Sick leave",
        );
        expect(calendarCellLabel(day({ status: "ABSENT", workedMinutes: 0 }))).toBe("Absent");
        expect(calendarCellLabel(day({ status: "INCOMPLETE", workedMinutes: 0 }))).toBe("No clock out");
    });

    it("is empty for days that have not happened", () => {
        expect(calendarCellLabel(day({ status: "PENDING", workedMinutes: 0 }))).toBe("");
    });
});

describe("summariseLocations", () => {
    it("lists each distinct place once, with the best accuracy", () => {
        const result = summariseLocations([
            { location: shared("Lucknow", 60) },
            { location: shared("Lucknow", 15) },
            { location: shared("Kanpur", 40) },
        ]);
        expect(result.places).toEqual(["Lucknow, Uttar Pradesh, India", "Kanpur, Uttar Pradesh, India"]);
        expect(result.bestAccuracyM).toBe(15);
        expect(result.withoutLocation).toBe(0);
    });

    it("counts punches that have no place and ignores corrections", () => {
        const result = summariseLocations([
            { location: { status: "DENIED", city: null, state: null, country: null, accuracyM: null } },
            { location: shared(null, 30) },
            { location: null },
        ]);
        expect(result.places).toEqual([]);
        expect(result.withoutLocation).toBe(2);
        expect(result.bestAccuracyM).toBe(30);
    });

    it("handles a day with no punches", () => {
        expect(summariseLocations([])).toEqual({ places: [], bestAccuracyM: null, withoutLocation: 0 });
    });
});

describe("accuracyLabel", () => {
    it("rates the accuracy of a fix", () => {
        expect(accuracyLabel(20)).toBe("Good (±20 m)");
        expect(accuracyLabel(120)).toBe("Fair (±120 m)");
        expect(accuracyLabel(900)).toBe("Low (±900 m)");
        expect(accuracyLabel(null)).toBeNull();
    });
});
