import { ATTENDANCE_POLICY } from "@/features/attendance/constants";
import { addDays, istWeekday } from "@/features/attendance/utils/ist";
import type { Gender } from "@/features/employees/constants";
import { LEAVE_POLICY, type LeaveDayPart } from "@/features/leave/constants";

/** A business-rule violation. `code` maps onto the action error codes (VALIDATION or CONFLICT). */
export class LeaveRuleError extends Error {
    constructor(
        message: string,
        readonly code: "VALIDATION" | "CONFLICT" = "VALIDATION",
    ) {
        super(message);
        this.name = "LeaveRuleError";
    }
}

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

/** Half days are the smallest unit, so every figure is kept to one decimal place without float drift. */
const roundToHalf = (value: number) => Math.round(value * 2) / 2;

/** A normal working day: not a weekly off and not a company holiday. */
export function isWorkingDay(
    date: string,
    holidays: ReadonlySet<string>,
    weeklyOffDays: readonly number[] = ATTENDANCE_POLICY.weeklyOffDays,
): boolean {
    return !holidays.has(date) && !weeklyOffDays.includes(istWeekday(date));
}

/**
 * How many days of leave a request uses. Weekly offs and holidays are free unless the leave type counts them
 * (for example maternity leave). A half day is 0.5, and nothing at all on a day off.
 */
export function countLeaveDays({
    start,
    end,
    dayPart,
    holidays,
    countNonWorkingDays,
    weeklyOffDays = ATTENDANCE_POLICY.weeklyOffDays,
}: {
    start: string;
    end: string;
    dayPart: LeaveDayPart;
    holidays: ReadonlySet<string>;
    countNonWorkingDays: boolean;
    weeklyOffDays?: readonly number[];
}): number {
    if (end < start) return 0;
    let days = 0;
    for (let date = start; date <= end; date = addDays(date, 1)) {
        if (countNonWorkingDays || isWorkingDay(date, holidays, weeklyOffDays)) days += 1;
    }
    return dayPart === "FULL" ? days : days * 0.5;
}

/**
 * The allowance for a year. Someone who joined during the year gets it in proportion to the months left (the joining
 * month counts), rounded to the nearest half day. Joined before the year: all of it. Joined after: none.
 */
export function proratedEntitlement({
    annualDays,
    year,
    joinDate,
}: {
    annualDays: number;
    year: number;
    joinDate: string;
}): number {
    const joinYear = Number(joinDate.slice(0, 4));
    if (joinYear < year) return annualDays;
    if (joinYear > year) return 0;
    const monthsLeft = 12 - Number(joinDate.slice(5, 7)) + 1;
    return roundToHalf((annualDays * monthsLeft) / 12);
}

export type BalanceBreakdown = { total: number; used: number; pending: number; available: number };

/** What is left: everything granted, less approved leave and leave still waiting for a decision. */
export function computeBalance({
    allocated,
    carriedForward,
    adjustment,
    approved,
    pending,
}: {
    allocated: number;
    carriedForward: number;
    adjustment: number;
    approved: number;
    pending: number;
}): BalanceBreakdown {
    const total = allocated + carriedForward + adjustment;
    return { total, used: approved, pending, available: total - approved - pending };
}

type RangeLike = { startDate: string; endDate: string; dayPart: LeaveDayPart };

/**
 * Whether two requests ask for the same time off. Two different halves of one day are fine (morning off, then
 * afternoon off); anything else that shares a date clashes.
 */
export function leaveRangesOverlap(a: RangeLike, b: RangeLike): boolean {
    if (a.endDate < b.startDate || b.endDate < a.startDate) return false;
    const aSingleHalf = a.dayPart !== "FULL" && a.startDate === a.endDate;
    const bSingleHalf = b.dayPart !== "FULL" && b.startDate === b.endDate;
    if (aSingleHalf && bSingleHalf && a.startDate === b.startDate) return a.dayPart === b.dayPart;
    return true;
}

export function isLeaveTypeApplicable(
    type: { applicableGender: Gender | null },
    employee: { gender: Gender | null },
): boolean {
    return type.applicableGender === null || type.applicableGender === employee.gender;
}

/** Throws a `LeaveRuleError` when a request breaks the leave type's rules. `days` is the counted length. */
export function assertLeaveRules({
    type,
    startDate,
    endDate,
    dayPart,
    days,
    today,
    enforceWindow,
}: {
    type: {
        name: string;
        allowHalfDay: boolean;
        minNoticeDays: number;
        maxPastDays: number;
        maxConsecutiveDays: number | null;
    };
    startDate: string;
    endDate: string;
    dayPart: LeaveDayPart;
    days: number;
    today: string;
    /** HR recording leave on someone's behalf skips the notice and back-dating limits. */
    enforceWindow: boolean;
}): void {
    if (endDate < startDate) throw new LeaveRuleError("The end date cannot be before the start date.");
    if (startDate.slice(0, 4) !== endDate.slice(0, 4)) {
        throw new LeaveRuleError("A request cannot span two calendar years. Apply separately for each year.");
    }
    if (dayPart !== "FULL" && startDate !== endDate) {
        throw new LeaveRuleError("A half day can only be taken on a single date.");
    }
    if (dayPart !== "FULL" && !type.allowHalfDay) {
        throw new LeaveRuleError(`${type.name} cannot be taken as a half day.`);
    }
    if (days <= 0) {
        throw new LeaveRuleError("That period has no working days. Weekly offs and holidays are not counted.");
    }
    if (days > LEAVE_POLICY.maxRequestDays) {
        throw new LeaveRuleError(`A single request cannot be for more than ${LEAVE_POLICY.maxRequestDays} days.`);
    }
    if (type.maxConsecutiveDays !== null && days > type.maxConsecutiveDays) {
        throw new LeaveRuleError(
            `A single ${type.name} request cannot be for more than ${plural(type.maxConsecutiveDays, "day")}.`,
        );
    }

    if (!enforceWindow) return;
    if (type.minNoticeDays > 0 && startDate < addDays(today, type.minNoticeDays)) {
        const notice = type.minNoticeDays === 1 ? "1 day's" : `${type.minNoticeDays} days'`;
        throw new LeaveRuleError(`${type.name} needs at least ${notice} notice.`);
    }
    if (startDate < addDays(today, -type.maxPastDays)) {
        throw new LeaveRuleError(
            type.maxPastDays === 0
                ? `${type.name} cannot be applied for dates in the past.`
                : `${type.name} can only be applied for up to ${plural(type.maxPastDays, "day")} in the past.`,
        );
    }
}
