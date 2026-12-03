import { formatClockHours, formatDecimalHours } from "@/features/timesheets/utils/work-hours";
import { formatDateKey } from "@/lib/date";

/** Display both clock and decimal work hours, e.g. "8:36 (8.6 h)". */
export function formatWorkHours(minutes: number): string {
    return `${formatClockHours(minutes)} (${formatDecimalHours(minutes)} h)`;
}

/** Short period date range, e.g. "1 – 5 Dec 2026". */
export function formatPeriodRange(startDate: string, endDate: string): string {
    const sameMonth = startDate.slice(0, 7) === endDate.slice(0, 7);
    const from = formatDateKey(startDate, sameMonth ? "d" : "d MMM yyyy");
    return `${from} – ${formatDateKey(endDate, "d MMM yyyy")}`;
}

/** Display a stored 24h "HH:mm" in 12h form when preferred; falls back to raw value. */
export function formatTimeDisplay(time: string, use12h = true): string {
    if (!use12h) return time;
    const match = /^(\d{2}):(\d{2})$/.exec(time);
    if (!match) return time;
    let hours = Number(match[1]);
    const minutes = match[2];
    const suffix = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    if (hours === 0) hours = 12;
    return `${hours}:${minutes} ${suffix}`;
}
