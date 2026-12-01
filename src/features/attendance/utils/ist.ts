/**
 * India has no daylight saving, so IST is always UTC+05:30. That lets us do day maths with plain arithmetic
 * instead of depending on the server's (or the device's) timezone.
 */
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" in IST for an instant. */
export function istDateKey(instant: Date): string {
    return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Minutes since IST midnight (0-1439). */
export function istMinutesOfDay(instant: Date): number {
    const shifted = new Date(instant.getTime() + IST_OFFSET_MS);
    return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/** The instant at which `time` ("HH:mm") occurs on the IST calendar day `dateKey`. */
export function istInstant(dateKey: string, time: string): Date {
    return new Date(`${dateKey}T${time}:00+05:30`);
}

/** Half-open interval `[start, end)` covering one IST calendar day. */
export function istDayBounds(dateKey: string): { start: Date; end: Date } {
    const start = istInstant(dateKey, "00:00");
    return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** 0 = Sunday ... 6 = Saturday, for a calendar day. */
export function istWeekday(dateKey: string): number {
    return new Date(`${dateKey}T00:00:00Z`).getUTCDay();
}

export function addDays(dateKey: string, days: number): string {
    return new Date(new Date(`${dateKey}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function isDateKey(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export function parseMonthKey(value: string): { year: number; month: number } | null {
    const match = /^(\d{4})-(\d{2})$/.exec(value);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    return month >= 1 && month <= 12 ? { year, month } : null;
}

export function daysInMonth(year: number, month: number): number {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** First and last calendar day of a "YYYY-MM" month. */
export function monthRange(monthKey: string): { from: string; to: string } {
    const parsed = parseMonthKey(monthKey);
    if (!parsed) throw new RangeError(`Invalid month: ${monthKey}`);
    const mm = String(parsed.month).padStart(2, "0");
    return {
        from: `${parsed.year}-${mm}-01`,
        to: `${parsed.year}-${mm}-${String(daysInMonth(parsed.year, parsed.month)).padStart(2, "0")}`,
    };
}

export function monthKeyOf(dateKey: string): string {
    return dateKey.slice(0, 7);
}

export function shiftMonth(monthKey: string, delta: number): string {
    const parsed = parseMonthKey(monthKey);
    if (!parsed) throw new RangeError(`Invalid month: ${monthKey}`);
    const index = parsed.year * 12 + (parsed.month - 1) + delta;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}
