import { describe, expect, it } from "vitest";
import type { LeaveDayPart } from "@/features/leave/constants";
import {
    assertLeaveRules,
    computeBalance,
    countLeaveDays,
    isLeaveTypeApplicable,
    LeaveRuleError,
    leaveRangesOverlap,
    proratedEntitlement,
} from "@/features/leave/utils/leave-rules";

const NO_HOLIDAYS: ReadonlySet<string> = new Set();

describe("countLeaveDays", () => {
    it("counts working days only: weekly offs are skipped", () => {
        // Thursday 10 Dec to Tuesday 15 Dec 2026: Thu, Fri, (Sat, Sun), Mon, Tue.
        expect(
            countLeaveDays({
                start: "2026-12-10",
                end: "2026-12-15",
                dayPart: "FULL",
                holidays: NO_HOLIDAYS,
                countNonWorkingDays: false,
            }),
        ).toBe(4);
    });

    it("skips company holidays too", () => {
        expect(
            countLeaveDays({
                start: "2026-12-24",
                end: "2026-12-28",
                dayPart: "FULL",
                holidays: new Set(["2026-12-25"]),
                countNonWorkingDays: false,
            }),
        ).toBe(2); // Thu 24, Mon 28 (Fri is a holiday, Sat and Sun are off)
    });

    it("counts every calendar day when the leave type says so", () => {
        expect(
            countLeaveDays({
                start: "2026-12-10",
                end: "2026-12-15",
                dayPart: "FULL",
                holidays: new Set(["2026-12-11"]),
                countNonWorkingDays: true,
            }),
        ).toBe(6);
    });

    it("counts a half day as 0.5, and nothing on a day off", () => {
        const half = {
            start: "2026-12-10",
            end: "2026-12-10",
            dayPart: "FIRST_HALF" as const,
            holidays: NO_HOLIDAYS,
            countNonWorkingDays: false,
        };
        expect(countLeaveDays(half)).toBe(0.5);
        expect(countLeaveDays({ ...half, start: "2026-12-12", end: "2026-12-12" })).toBe(0);
    });

    it("is zero for a range that is all days off", () => {
        expect(
            countLeaveDays({
                start: "2026-12-12",
                end: "2026-12-13",
                dayPart: "FULL",
                holidays: NO_HOLIDAYS,
                countNonWorkingDays: false,
            }),
        ).toBe(0);
    });
});

describe("proratedEntitlement", () => {
    it("gives the full allowance to someone who joined before the year", () => {
        expect(proratedEntitlement({ annualDays: 12, year: 2026, joinDate: "2025-06-01" })).toBe(12);
    });

    it("prorates by the months left, counting the joining month", () => {
        // Joined in July: 6 of 12 months.
        expect(proratedEntitlement({ annualDays: 12, year: 2026, joinDate: "2026-07-20" })).toBe(6);
        // October: 3 of 12 months of 10 days is 2.5.
        expect(proratedEntitlement({ annualDays: 10, year: 2026, joinDate: "2026-10-01" })).toBe(2.5);
    });

    it("rounds to the nearest half day", () => {
        // 15 days, joined in February: 11/12 of 15 = 13.75 -> 14.
        expect(proratedEntitlement({ annualDays: 15, year: 2026, joinDate: "2026-02-10" })).toBe(14);
        // 10 days, joined in May: 8/12 of 10 = 6.67 -> 6.5.
        expect(proratedEntitlement({ annualDays: 10, year: 2026, joinDate: "2026-05-04" })).toBe(6.5);
    });

    it("gives nothing for a year before joining", () => {
        expect(proratedEntitlement({ annualDays: 12, year: 2026, joinDate: "2027-01-05" })).toBe(0);
    });
});

describe("computeBalance", () => {
    it("adds allocation, carry forward and adjustments, then takes away what is used or reserved", () => {
        expect(computeBalance({ allocated: 12, carriedForward: 3, adjustment: -1, approved: 4, pending: 2 })).toEqual({
            total: 14,
            used: 4,
            pending: 2,
            available: 8,
        });
    });

    it("can go negative after an adjustment, and says so", () => {
        expect(
            computeBalance({ allocated: 2, carriedForward: 0, adjustment: 0, approved: 3, pending: 0 }).available,
        ).toBe(-1);
    });
});

describe("leaveRangesOverlap", () => {
    const full = (start: string, end: string) => ({ startDate: start, endDate: end, dayPart: "FULL" as const });
    const half = (date: string, dayPart: "FIRST_HALF" | "SECOND_HALF") => ({
        startDate: date,
        endDate: date,
        dayPart,
    });

    it("detects shared days", () => {
        expect(leaveRangesOverlap(full("2026-12-10", "2026-12-12"), full("2026-12-12", "2026-12-14"))).toBe(true);
        expect(leaveRangesOverlap(full("2026-12-10", "2026-12-12"), full("2026-12-13", "2026-12-14"))).toBe(false);
    });

    it("lets two different halves of one day coexist, but not the same half", () => {
        expect(leaveRangesOverlap(half("2026-12-10", "FIRST_HALF"), half("2026-12-10", "SECOND_HALF"))).toBe(false);
        expect(leaveRangesOverlap(half("2026-12-10", "FIRST_HALF"), half("2026-12-10", "FIRST_HALF"))).toBe(true);
    });

    it("never lets a half day sit inside a full day", () => {
        expect(leaveRangesOverlap(full("2026-12-10", "2026-12-10"), half("2026-12-10", "SECOND_HALF"))).toBe(true);
        expect(leaveRangesOverlap(full("2026-12-09", "2026-12-11"), half("2026-12-10", "FIRST_HALF"))).toBe(true);
    });
});

describe("assertLeaveRules", () => {
    const type = {
        name: "Casual leave",
        allowHalfDay: true,
        minNoticeDays: 0,
        maxPastDays: 7,
        maxConsecutiveDays: 5 as number | null,
    };
    const request = {
        type,
        startDate: "2026-12-14",
        endDate: "2026-12-15",
        dayPart: "FULL" as LeaveDayPart,
        days: 2,
        today: "2026-12-10",
        enforceWindow: true,
    };
    const rejects = (overrides: Partial<typeof request>, pattern: RegExp) => {
        expect(() => assertLeaveRules({ ...request, ...overrides })).toThrow(pattern);
        expect(() => assertLeaveRules({ ...request, ...overrides })).toThrow(LeaveRuleError);
    };

    it("accepts an ordinary request", () => {
        expect(() => assertLeaveRules(request)).not.toThrow();
    });

    it("rejects an end before the start, and a request across two years", () => {
        rejects({ endDate: "2026-12-13" }, /cannot be before/i);
        rejects({ startDate: "2026-12-30", endDate: "2027-01-02" }, /two calendar years/i);
    });

    it("only allows half days on a single date, and only where the type allows them", () => {
        rejects({ dayPart: "FIRST_HALF" }, /single date/i);
        rejects(
            { dayPart: "FIRST_HALF", endDate: "2026-12-14", days: 0.5, type: { ...type, allowHalfDay: false } },
            /half day/i,
        );
        expect(() =>
            assertLeaveRules({ ...request, dayPart: "SECOND_HALF", endDate: "2026-12-14", days: 0.5 }),
        ).not.toThrow();
    });

    it("rejects a period with no working days", () => {
        rejects({ startDate: "2026-12-12", endDate: "2026-12-13", days: 0 }, /no working days/i);
    });

    it("enforces notice and how far back leave may be applied", () => {
        const earned = { ...type, minNoticeDays: 3, maxPastDays: 0 };
        rejects({ type: earned, startDate: "2026-12-11", endDate: "2026-12-11", days: 1 }, /3 days' notice/i);
        expect(() =>
            assertLeaveRules({ ...request, type: earned, startDate: "2026-12-14", endDate: "2026-12-14", days: 1 }),
        ).not.toThrow();

        rejects({ startDate: "2026-12-01", endDate: "2026-12-01", days: 1 }, /up to 7 days/i);
        rejects(
            { type: { ...type, maxPastDays: 0 }, startDate: "2026-12-09", endDate: "2026-12-09", days: 1 },
            /past/i,
        );
    });

    it("skips notice and back-dating limits when HR records leave", () => {
        expect(() =>
            assertLeaveRules({
                ...request,
                startDate: "2026-11-02",
                endDate: "2026-11-02",
                days: 1,
                enforceWindow: false,
            }),
        ).not.toThrow();
    });

    it("limits how long one request can be", () => {
        rejects({ days: 6 }, /more than 5 days/i);
        expect(() =>
            assertLeaveRules({ ...request, type: { ...type, maxConsecutiveDays: null }, days: 20 }),
        ).not.toThrow();
        rejects({ type: { ...type, maxConsecutiveDays: null }, days: 100 }, /90 days/i);
    });
});

describe("isLeaveTypeApplicable", () => {
    it("lets everyone take an unrestricted type, and restricts the rest by gender", () => {
        expect(isLeaveTypeApplicable({ applicableGender: null }, { gender: null })).toBe(true);
        expect(isLeaveTypeApplicable({ applicableGender: "FEMALE" }, { gender: "FEMALE" })).toBe(true);
        expect(isLeaveTypeApplicable({ applicableGender: "FEMALE" }, { gender: "MALE" })).toBe(false);
        expect(isLeaveTypeApplicable({ applicableGender: "FEMALE" }, { gender: null })).toBe(false);
    });
});
