import { LEAVE_DAY_PART_LABELS, type LeaveDayPart } from "@/features/leave/constants";
import { formatDateKey } from "@/lib/date";

/** "1 day", "2.5 days". */
export function formatDays(days: number): string {
    return `${days} ${days === 1 ? "day" : "days"}`;
}

/**
 * "Mon, 14 Dec 2026" for one date, "14 – 16 Dec 2026" within a month, "28 Dec – 31 Dec 2026" across months. A half
 * day says which half.
 */
export function formatLeavePeriod({
    startDate,
    endDate,
    dayPart = "FULL",
}: {
    startDate: string;
    endDate: string;
    dayPart?: LeaveDayPart;
}): string {
    if (startDate === endDate) {
        const date = formatDateKey(startDate, "EEE, dd MMM yyyy");
        return dayPart === "FULL" ? date : `${date} · ${LEAVE_DAY_PART_LABELS[dayPart]}`;
    }
    const sameMonth = startDate.slice(0, 7) === endDate.slice(0, 7);
    const from = formatDateKey(startDate, sameMonth ? "dd" : "dd MMM");
    return `${from} – ${formatDateKey(endDate, "dd MMM yyyy")}`;
}
