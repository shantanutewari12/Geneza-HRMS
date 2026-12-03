/** Parse "HH:mm" (24h) into minutes since midnight. Returns null if invalid. */
export function parseTimeToMinutes(value: string): number | null {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
}

export class WorkHoursError extends Error {
    constructor(
        message: string,
        readonly code: "INVALID_TIME" | "EMPTY_RANGE" | "OVERLAP" = "INVALID_TIME",
    ) {
        super(message);
        this.name = "WorkHoursError";
    }
}

/** Duration in minutes between two same-day "HH:mm" times. to must be after from. */
export function minutesBetween(from: string, to: string): number {
    const fromMinutes = parseTimeToMinutes(from);
    const toMinutes = parseTimeToMinutes(to);
    if (fromMinutes === null || toMinutes === null) {
        throw new WorkHoursError("Times must use 24-hour HH:mm format.", "INVALID_TIME");
    }
    const duration = toMinutes - fromMinutes;
    if (duration <= 0) {
        throw new WorkHoursError("To time must be after from time on the same day.", "EMPTY_RANGE");
    }
    return duration;
}

/** Clock-style duration label, e.g. 516 → "8:36". */
export function formatClockHours(minutes: number): string {
    const safe = Math.max(0, Math.trunc(minutes));
    const hours = Math.floor(safe / 60);
    const mins = safe % 60;
    return `${hours}:${String(mins).padStart(2, "0")}`;
}

/** Decimal hours rounded to 2 places. */
export function formatDecimalHours(minutes: number): number {
    return Math.round((minutes / 60) * 100) / 100;
}

/** Half-open interval overlap on the same day: [aFrom, aTo) vs [bFrom, bTo). */
export function rangesOverlap(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
    const aStart = parseTimeToMinutes(aFrom);
    const aEnd = parseTimeToMinutes(aTo);
    const bStart = parseTimeToMinutes(bFrom);
    const bEnd = parseTimeToMinutes(bTo);
    if (aStart === null || aEnd === null || bStart === null || bEnd === null) {
        throw new WorkHoursError("Times must use 24-hour HH:mm format.", "INVALID_TIME");
    }
    return aStart < bEnd && bStart < aEnd;
}

export type TimeRange = { fromTime: string; toTime: string; id?: string };

/** Throws WorkHoursError when candidate overlaps any existing range (excluding itself by id). */
export function assertNoOverlap(candidate: TimeRange, existing: readonly TimeRange[]): void {
    for (const other of existing) {
        if (candidate.id && other.id && candidate.id === other.id) continue;
        if (rangesOverlap(candidate.fromTime, candidate.toTime, other.fromTime, other.toTime)) {
            throw new WorkHoursError(
                `This time overlaps another entry (${other.fromTime}–${other.toTime}).`,
                "OVERLAP",
            );
        }
    }
}
