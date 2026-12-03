import { tz } from "@date-fns/tz";
import { format } from "date-fns";

/** All user-facing times are shown in India Standard Time, whatever the device's timezone is. */
export const APP_TIME_ZONE = "Asia/Kolkata";

const inIst = { in: tz(APP_TIME_ZONE) };

function toDate(value: Date | string | null | undefined): Date | null {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value: Date | string | null | undefined): string {
    const date = toDate(value);
    return date ? format(date, "dd MMM yyyy, HH:mm", inIst) : "—";
}

export function formatDate(value: Date | string | null | undefined): string {
    const date = toDate(value);
    return date ? format(date, "dd MMM yyyy", inIst) : "—";
}

/** Time of day in IST, e.g. "09:30". */
export function formatTime(value: Date | string | null | undefined): string {
    const date = toDate(value);
    return date ? format(date, "HH:mm", inIst) : "—";
}

/** Time of day in IST on a 12-hour clock, e.g. "9:30 AM". */
export function formatTime12(value: Date | string | null | undefined): string {
    const date = toDate(value);
    return date ? format(date, "h:mm a", inIst) : "—";
}

/** The pieces of the big clock: "9:41", "AM" and "07" (seconds). */
export function formatClockParts(value: Date): { time: string; period: string; seconds: string } {
    return {
        time: format(value, "h:mm", inIst),
        period: format(value, "a", inIst),
        seconds: format(value, "ss", inIst),
    };
}

/** A calendar-day key ("YYYY-MM-DD") as text. Anchored at noon IST so the day can never shift. */
export function formatDateKey(dateKey: string, pattern = "EEE, dd MMM yyyy"): string {
    return format(new Date(`${dateKey}T12:00:00+05:30`), pattern, inIst);
}
