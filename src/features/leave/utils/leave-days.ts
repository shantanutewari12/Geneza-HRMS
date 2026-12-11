import { addDays } from "@/features/attendance/utils/ist";
import type { LeaveDayPart } from "@/features/leave/constants";

export type LeaveOnDay = { name: string; dayPart: LeaveDayPart; isPaid: boolean };

type LeaveSpan = { startDate: string; endDate: string; dayPart: LeaveDayPart; name: string; isPaid: boolean };

/**
 * The leave covering each calendar day between `from` and `to`. Used to mark approved leave on the attendance
 * calendar. When two half days share a date the first one listed is kept: either way the day is on leave.
 */
export function leaveByDay(spans: readonly LeaveSpan[], from: string, to: string): Map<string, LeaveOnDay> {
    const byDay = new Map<string, LeaveOnDay>();
    for (const span of spans) {
        const start = span.startDate < from ? from : span.startDate;
        const end = span.endDate > to ? to : span.endDate;
        for (let date = start; date <= end; date = addDays(date, 1)) {
            if (!byDay.has(date)) {
                byDay.set(date, { name: span.name, dayPart: span.dayPart, isPaid: span.isPaid });
            }
        }
    }
    return byDay;
}

/** The leave that covers a given date, in the order given. */
export function leavesOnDate<T extends { startDate: string; endDate: string }>(
    leaves: readonly T[],
    date: string,
): T[] {
    return leaves.filter((leave) => leave.startDate <= date && date <= leave.endDate);
}
