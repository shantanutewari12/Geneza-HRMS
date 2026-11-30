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
