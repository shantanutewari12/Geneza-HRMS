import {
    ATTENDANCE_POLICY,
    type DayStatus,
    type PunchKind,
    type PunchReviewReason,
    type PunchSource,
} from "@/features/attendance/constants";
import { istDateKey, istMinutesOfDay, istWeekday } from "@/features/attendance/utils/ist";
import type { LeaveDayPart } from "@/features/leave/constants";
import type { LeaveOnDay } from "@/features/leave/utils/leave-days";

/** A business-rule violation. `code` maps onto the action error codes (VALIDATION or CONFLICT). */
export class PunchRuleError extends Error {
    constructor(
        message: string,
        readonly code: "VALIDATION" | "CONFLICT" = "CONFLICT",
    ) {
        super(message);
        this.name = "PunchRuleError";
    }
}

export type PunchLike = { kind: PunchKind; at: Date };

const MINUTE_MS = 60_000;
const toMinutes = (time: string) => {
    const [hours = "0", minutes = "0"] = time.split(":");
    return Number(hours) * 60 + Number(minutes);
};

/**
 * Decides which instant a punch is recorded at, and whether HR should look at it.
 * Live punches always use the server clock. Offline punches keep the device time (that is when it really happened),
 * but never from the future and never older than the policy allows.
 */
export function resolvePunchTime({
    serverNow,
    deviceTime,
    source,
    policy = ATTENDANCE_POLICY,
}: {
    serverNow: Date;
    deviceTime: Date | null;
    source: PunchSource;
    policy?: typeof ATTENDANCE_POLICY;
}): { effectiveAt: Date; reviewReason: PunchReviewReason | null } {
    const toleranceMs = policy.clockSkewToleranceSeconds * 1000;

    if (source !== "OFFLINE_SYNC") {
        const skewed = deviceTime !== null && Math.abs(deviceTime.getTime() - serverNow.getTime()) > toleranceMs;
        return { effectiveAt: serverNow, reviewReason: skewed ? "CLOCK_SKEW" : null };
    }

    if (!deviceTime) throw new PunchRuleError("An offline punch needs the time it was recorded.", "VALIDATION");

    const ahead = deviceTime.getTime() - serverNow.getTime();
    if (ahead > toleranceMs) return { effectiveAt: serverNow, reviewReason: "FUTURE_DEVICE_TIME" };
    if (ahead >= 0) return { effectiveAt: serverNow, reviewReason: null };

    const delayMs = -ahead;
    if (delayMs > policy.offlinePunchMaxAgeHours * 60 * MINUTE_MS) {
        throw new PunchRuleError(
            "This punch is too old to sync. Please request an attendance correction for that day.",
            "VALIDATION",
        );
    }
    return {
        effectiveAt: deviceTime,
        reviewReason: delayMs > policy.offlineReviewDelayMinutes * MINUTE_MS ? "OFFLINE_DELAY" : null,
    };
}

/** Throws a `PunchRuleError` when the new punch would break the clock in / clock out sequence. */
export function assertPunchAllowed({
    kind,
    effectiveAt,
    previous,
    policy = ATTENDANCE_POLICY,
}: {
    kind: PunchKind;
    effectiveAt: Date;
    previous: PunchLike | null;
    policy?: typeof ATTENDANCE_POLICY;
}): void {
    const sameDay = previous !== null && istDateKey(previous.at) === istDateKey(effectiveAt);

    // A new day always starts with a clock in, even when yesterday's clock out was forgotten.
    if (!previous || !sameDay) {
        if (kind === "OUT") throw new PunchRuleError("Clock in first.");
        if (previous && effectiveAt.getTime() <= previous.at.getTime()) {
            throw new PunchRuleError("This punch is out of order with your latest punch.");
        }
        return;
    }

    if (previous.kind === kind) {
        throw new PunchRuleError(kind === "IN" ? "You are already clocked in." : "You are already clocked out.");
    }
    if (effectiveAt.getTime() <= previous.at.getTime()) {
        throw new PunchRuleError("This punch is out of order with your latest punch.");
    }
    if (effectiveAt.getTime() - previous.at.getTime() < policy.minPunchGapSeconds * 1000) {
        throw new PunchRuleError("You just punched. Please wait a minute before punching again.");
    }
}

export type Session = { start: Date; end: Date | null };

/** Pairs clock ins with the next clock out. A clock out without a clock in is ignored. */
export function buildSessions(punches: readonly PunchLike[]): { sessions: Session[]; openSince: Date | null } {
    const ordered = [...punches].sort((a, b) => a.at.getTime() - b.at.getTime());
    const sessions: Session[] = [];
    let open: Date | null = null;
    for (const punch of ordered) {
        if (punch.kind === "IN") {
            if (open === null) open = punch.at;
        } else if (open !== null) {
            sessions.push({ start: open, end: punch.at });
            open = null;
        }
    }
    if (open !== null) sessions.push({ start: open, end: null });
    return { sessions, openSince: open };
}

/** Minutes worked across the punches. An open session counts until `now` (pass null to ignore it). */
export function workedMinutesOf(punches: readonly PunchLike[], now: Date | null): number {
    const { sessions } = buildSessions(punches);
    let ms = 0;
    for (const session of sessions) {
        const end = session.end ?? now;
        if (end) ms += Math.max(0, end.getTime() - session.start.getTime());
    }
    return Math.floor(ms / MINUTE_MS);
}

export type DayRecord = {
    date: string;
    status: DayStatus;
    workedMinutes: number;
    firstIn: Date | null;
    lastOut: Date | null;
    late: boolean;
    earlyDeparture: boolean;
    /** Currently clocked in (only ever true for today). */
    clockedIn: boolean;
    holidayName: string | null;
    /** Approved leave covering the day (the leave type's name), whether or not it ended up marking the day. */
    leaveName: string | null;
    leaveDayPart: LeaveDayPart | null;
    /** From the leave type; null when the day has no approved leave. */
    leaveIsPaid: boolean | null;
};

export function isWeeklyOff(date: string, policy = ATTENDANCE_POLICY): boolean {
    return policy.weeklyOffDays.includes(istWeekday(date));
}

/** The attendance outcome of one calendar day, from that day's punches. Pure: everything it needs is passed in. */
export function evaluateDay({
    date,
    punches,
    today,
    now,
    holidayName,
    leave = null,
    employment,
    policy = ATTENDANCE_POLICY,
}: {
    date: string;
    punches: readonly PunchLike[];
    today: string;
    now: Date;
    holidayName: string | null;
    /** Approved leave on this day, if any. */
    leave?: LeaveOnDay | null;
    employment: { joinDate: string; exitDate: string | null };
    policy?: typeof ATTENDANCE_POLICY;
}): DayRecord {
    const { sessions, openSince } = buildSessions(punches);
    const closed = sessions.filter((session): session is { start: Date; end: Date } => session.end !== null);
    const isToday = date === today;
    const clockedIn = isToday && openSince !== null;

    let workedMs = closed.reduce((total, session) => total + (session.end.getTime() - session.start.getTime()), 0);
    if (clockedIn && openSince) workedMs += Math.max(0, now.getTime() - openSince.getTime());
    const workedMinutes = Math.floor(workedMs / MINUTE_MS);

    const firstIn = sessions[0]?.start ?? null;
    const lastOut = closed.at(-1)?.end ?? null;
    const base: DayRecord = {
        date,
        status: "PENDING",
        workedMinutes,
        firstIn,
        lastOut,
        late: false,
        earlyDeparture: false,
        clockedIn,
        holidayName: holidayName ?? null,
        leaveName: leave?.name ?? null,
        leaveDayPart: leave?.dayPart ?? null,
        leaveIsPaid: leave ? leave.isPaid : null,
    };

    if (date < employment.joinDate || (employment.exitDate !== null && date > employment.exitDate)) {
        return { ...base, status: "NOT_EMPLOYED" };
    }
    if (holidayName) return { ...base, status: "HOLIDAY" };
    if (isWeeklyOff(date, policy)) return { ...base, status: "WEEKEND" };

    // A full day of approved leave is not an absence. If the person worked anyway, the work still counts.
    if (leave?.dayPart === "FULL" && sessions.length === 0) return { ...base, status: "ON_LEAVE" };

    if (sessions.length === 0) return { ...base, status: date < today ? "ABSENT" : "PENDING" };

    // On a half day of leave only the other half is expected, so half a day's work is a full day here.
    const halfDayLeave = leave !== null && leave.dayPart !== "FULL";
    const fullDayMinutes = halfDayLeave ? policy.halfDayMinutes : policy.fullDayMinutes;

    const late =
        firstIn !== null &&
        leave?.dayPart !== "FIRST_HALF" &&
        istMinutesOfDay(firstIn) > toMinutes(policy.shiftStart) + policy.graceMinutes;
    const withFlags = { ...base, late };

    if (openSince !== null) {
        return { ...withFlags, status: isToday ? "IN_PROGRESS" : date > today ? "PENDING" : "INCOMPLETE" };
    }

    // Today is not final until the shift is over: someone who clocked out for lunch can still clock back in, so
    // a short day is "in progress" (and not "left early") until a full day is worked or the shift has ended.
    const dayInProgress = isToday && istMinutesOfDay(now) < toMinutes(policy.shiftEnd);
    if (dayInProgress && workedMinutes < fullDayMinutes) return { ...withFlags, status: "IN_PROGRESS" };

    const status: DayStatus =
        workedMinutes >= fullDayMinutes ? "PRESENT" : workedMinutes >= policy.halfDayMinutes ? "HALF_DAY" : "ABSENT";
    const earlyDeparture =
        lastOut !== null &&
        workedMinutes > 0 &&
        leave?.dayPart !== "SECOND_HALF" &&
        istMinutesOfDay(lastOut) < toMinutes(policy.shiftEnd);
    return { ...withFlags, status, earlyDeparture };
}

export type AttendanceSummary = {
    present: number;
    halfDay: number;
    absent: number;
    incomplete: number;
    weekends: number;
    holidays: number;
    onLeave: number;
    pending: number;
    late: number;
    earlyDepartures: number;
    workedMinutes: number;
    /** Present days plus half days counted as 0.5. */
    presentEquivalent: number;
    /** Days that count towards attendance: present, half day, absent and missing clock out. */
    workingDays: number;
    /** Average worked minutes over the days with any recorded work. */
    averageWorkedMinutes: number;
};

export function summariseDays(days: readonly DayRecord[]): AttendanceSummary {
    const count = (status: DayStatus) => days.filter((day) => day.status === status).length;
    const present = count("PRESENT");
    const halfDay = count("HALF_DAY");
    const absent = count("ABSENT");
    const incomplete = count("INCOMPLETE");
    const workedMinutes = days.reduce((total, day) => total + day.workedMinutes, 0);
    const workedDays = days.filter((day) => day.workedMinutes > 0).length;
    return {
        present,
        halfDay,
        absent,
        incomplete,
        weekends: count("WEEKEND"),
        holidays: count("HOLIDAY"),
        onLeave: count("ON_LEAVE"),
        pending: count("PENDING") + count("IN_PROGRESS"),
        late: days.filter((day) => day.late).length,
        earlyDepartures: days.filter((day) => day.earlyDeparture).length,
        workedMinutes,
        presentEquivalent: present + halfDay * 0.5,
        workingDays: present + halfDay + absent + incomplete,
        averageWorkedMinutes: workedDays === 0 ? 0 : Math.round(workedMinutes / workedDays),
    };
}

/** "8h 05m" for a number of minutes. */
export function formatMinutes(minutes: number): string {
    const safe = Math.max(0, Math.round(minutes));
    return `${Math.floor(safe / 60)}h ${String(safe % 60).padStart(2, "0")}m`;
}
