import { describe, expect, it } from "vitest";
import { istInstant } from "@/features/attendance/utils/ist";
import type { LeaveOnDay } from "@/features/leave/utils/leave-days";
import {
    assertPunchAllowed,
    buildSessions,
    evaluateDay,
    PunchRuleError,
    resolvePunchTime,
    summariseDays,
    workedMinutesOf,
    type DayRecord,
} from "@/features/attendance/utils/attendance-rules";

const DAY = "2026-12-01"; // Tuesday
const at = (time: string, date = DAY) => istInstant(date, time);
const punch = (kind: "IN" | "OUT", time: string, date = DAY) => ({ kind, at: at(time, date) });
const employed: { joinDate: string; exitDate: string | null } = { joinDate: "2026-01-12", exitDate: null };

function evaluate(
    punches: ReturnType<typeof punch>[],
    options: {
        date?: string;
        today?: string;
        now?: Date;
        holiday?: string | null;
        leave?: LeaveOnDay | null;
        employment?: typeof employed;
    } = {},
) {
    const date = options.date ?? DAY;
    return evaluateDay({
        date,
        punches,
        today: options.today ?? "2026-12-10",
        now: options.now ?? at("12:00", options.today ?? "2026-12-10"),
        holidayName: options.holiday ?? null,
        leave: options.leave ?? null,
        employment: options.employment ?? employed,
    });
}

describe("resolvePunchTime", () => {
    const serverNow = at("10:00");

    it("uses the server clock for live punches", () => {
        expect(resolvePunchTime({ serverNow, deviceTime: at("10:00"), source: "WEB" })).toEqual({
            effectiveAt: serverNow,
            reviewReason: null,
        });
    });

    it("flags a device clock that disagrees with the server by more than the tolerance", () => {
        const result = resolvePunchTime({ serverNow, deviceTime: at("09:40"), source: "WEB" });
        expect(result.effectiveAt).toEqual(serverNow);
        expect(result.reviewReason).toBe("CLOCK_SKEW");
    });

    it("trusts the device time of a recent offline punch", () => {
        const result = resolvePunchTime({ serverNow, deviceTime: at("09:50"), source: "OFFLINE_SYNC" });
        expect(result.effectiveAt).toEqual(at("09:50"));
        expect(result.reviewReason).toBeNull();
    });

    it("flags an offline punch that arrives long after it happened", () => {
        const result = resolvePunchTime({ serverNow, deviceTime: at("08:00"), source: "OFFLINE_SYNC" });
        expect(result.effectiveAt).toEqual(at("08:00"));
        expect(result.reviewReason).toBe("OFFLINE_DELAY");
    });

    it("never accepts an offline punch from the future: it falls back to server time and is flagged", () => {
        const result = resolvePunchTime({ serverNow, deviceTime: at("13:00"), source: "OFFLINE_SYNC" });
        expect(result.effectiveAt).toEqual(serverNow);
        expect(result.reviewReason).toBe("FUTURE_DEVICE_TIME");
    });

    it("clamps a few seconds of harmless clock drift to the server time", () => {
        const result = resolvePunchTime({
            serverNow,
            deviceTime: new Date(serverNow.getTime() + 20_000),
            source: "OFFLINE_SYNC",
        });
        expect(result.effectiveAt).toEqual(serverNow);
        expect(result.reviewReason).toBeNull();
    });

    it("rejects offline punches older than a day, and offline punches with no device time", () => {
        expect(() =>
            resolvePunchTime({ serverNow, deviceTime: at("09:00", "2026-11-29"), source: "OFFLINE_SYNC" }),
        ).toThrow(PunchRuleError);
        expect(() => resolvePunchTime({ serverNow, deviceTime: null, source: "OFFLINE_SYNC" })).toThrow(PunchRuleError);
    });
});

describe("assertPunchAllowed", () => {
    const run = (kind: "IN" | "OUT", time: string, previous: ReturnType<typeof punch> | null, date = DAY) =>
        assertPunchAllowed({ kind, effectiveAt: at(time, date), previous });

    it("lets the first punch of the day be a clock in only", () => {
        expect(() => run("IN", "09:30", null)).not.toThrow();
        expect(() => run("OUT", "09:30", null)).toThrow(/clock in first/i);
    });

    it("requires clock in and clock out to alternate", () => {
        expect(() => run("OUT", "13:00", punch("IN", "09:30"))).not.toThrow();
        expect(() => run("IN", "14:00", punch("OUT", "13:00"))).not.toThrow();
        expect(() => run("IN", "10:00", punch("IN", "09:30"))).toThrow(/already clocked in/i);
        expect(() => run("OUT", "14:00", punch("OUT", "13:00"))).toThrow(/already clocked out/i);
    });

    it("blocks accidental double taps within the minimum gap", () => {
        expect(() =>
            assertPunchAllowed({
                kind: "OUT",
                effectiveAt: new Date(at("09:30").getTime() + 30_000),
                previous: punch("IN", "09:30"),
            }),
        ).toThrow(/wait/i);
    });

    it("refuses punches that are not after the latest punch", () => {
        expect(() => run("OUT", "09:00", punch("IN", "09:30"))).toThrow(/order/i);
    });

    it("starts a fresh day with a clock in even if yesterday was never clocked out", () => {
        const yesterday = punch("IN", "09:30", "2026-11-30");
        expect(() => run("IN", "09:30", yesterday)).not.toThrow();
        expect(() => run("OUT", "09:30", yesterday)).toThrow(/clock in first/i);
    });
});

describe("buildSessions", () => {
    it("pairs punches into sessions and detects an open one", () => {
        const { sessions, openSince } = buildSessions([
            punch("OUT", "13:00"),
            punch("IN", "09:30"),
            punch("IN", "14:00"),
        ]);
        expect(sessions).toHaveLength(2);
        expect(sessions[0]).toEqual({ start: at("09:30"), end: at("13:00") });
        expect(sessions[1]).toEqual({ start: at("14:00"), end: null });
        expect(openSince).toEqual(at("14:00"));
    });

    it("ignores a clock out that has no clock in", () => {
        expect(buildSessions([punch("OUT", "13:00")]).sessions).toHaveLength(0);
    });
});

describe("evaluateDay", () => {
    it("marks a full on-time day as present with the worked hours", () => {
        const day = evaluate([punch("IN", "09:30"), punch("OUT", "18:30")]);
        expect(day).toMatchObject({ status: "PRESENT", workedMinutes: 540, late: false, earlyDeparture: false });
        expect(day.firstIn).toEqual(at("09:30"));
        expect(day.lastOut).toEqual(at("18:30"));
    });

    it("sums several sessions and ignores the break between them", () => {
        const day = evaluate([
            punch("IN", "09:30"),
            punch("OUT", "13:00"),
            punch("IN", "14:00"),
            punch("OUT", "18:30"),
        ]);
        expect(day.workedMinutes).toBe(210 + 270);
        expect(day.status).toBe("PRESENT");
    });

    it("allows a grace period before calling someone late", () => {
        expect(evaluate([punch("IN", "09:45"), punch("OUT", "18:30")]).late).toBe(false);
        expect(evaluate([punch("IN", "09:46"), punch("OUT", "18:30")]).late).toBe(true);
    });

    it("flags early departures", () => {
        const day = evaluate([punch("IN", "09:30"), punch("OUT", "17:00")]);
        expect(day.earlyDeparture).toBe(true);
    });

    it("applies the full-day and half-day thresholds", () => {
        expect(evaluate([punch("IN", "09:00"), punch("OUT", "17:00")]).status).toBe("PRESENT");
        expect(evaluate([punch("IN", "09:00"), punch("OUT", "16:59")]).status).toBe("HALF_DAY");
        expect(evaluate([punch("IN", "09:00"), punch("OUT", "13:00")]).status).toBe("HALF_DAY");
        expect(evaluate([punch("IN", "09:00"), punch("OUT", "12:59")]).status).toBe("ABSENT");
    });

    it("is absent on a past working day with no punches, and pending today and in the future", () => {
        expect(evaluate([]).status).toBe("ABSENT");
        expect(evaluate([], { date: "2026-12-10", today: "2026-12-10" }).status).toBe("PENDING");
        expect(evaluate([], { date: "2026-12-11", today: "2026-12-10" }).status).toBe("PENDING");
    });

    it("reports a missing clock out for a past day, but shows today's open session as in progress", () => {
        expect(evaluate([punch("IN", "09:30")]).status).toBe("INCOMPLETE");

        const today = evaluate([punch("IN", "09:30", "2026-12-10")], {
            date: "2026-12-10",
            today: "2026-12-10",
            now: at("12:30", "2026-12-10"),
        });
        expect(today).toMatchObject({ status: "IN_PROGRESS", clockedIn: true, workedMinutes: 180 });
    });

    it("keeps today in progress, not absent or early, while the working day is still going on", () => {
        const today = "2026-12-10";
        const short = [punch("IN", "09:30", today), punch("OUT", "09:32", today)];
        const midday = evaluate(short, { date: today, today, now: at("11:00", today) });
        expect(midday).toMatchObject({ status: "IN_PROGRESS", earlyDeparture: false });

        // Once the shift is over, too little time does count as absent, and a full day is present at any time.
        expect(evaluate(short, { date: today, today, now: at("19:00", today) }).status).toBe("ABSENT");
        const full = [punch("IN", "09:00", today), punch("OUT", "17:00", today)];
        expect(evaluate(full, { date: today, today, now: at("17:30", today) }).status).toBe("PRESENT");
    });

    it("shows weekends and holidays as off days, holidays taking priority, while still showing any hours worked", () => {
        expect(evaluate([], { date: "2026-12-05" }).status).toBe("WEEKEND");
        expect(evaluate([], { date: "2026-12-05", holiday: "Founders Day" })).toMatchObject({
            status: "HOLIDAY",
            holidayName: "Founders Day",
        });
        const worked = evaluate([punch("IN", "10:00", "2026-12-06"), punch("OUT", "12:00", "2026-12-06")], {
            date: "2026-12-06",
        });
        expect(worked).toMatchObject({ status: "WEEKEND", workedMinutes: 120, late: false });
    });

    it("is not employed before joining or after leaving", () => {
        expect(evaluate([], { employment: { joinDate: "2026-12-02", exitDate: null } }).status).toBe("NOT_EMPLOYED");
        expect(evaluate([], { employment: { joinDate: "2026-01-01", exitDate: "2026-11-30" } }).status).toBe(
            "NOT_EMPLOYED",
        );
    });
});

describe("summariseDays", () => {
    it("counts each kind of day and totals the hours", () => {
        const base: DayRecord = {
            date: DAY,
            status: "PRESENT",
            workedMinutes: 540,
            firstIn: null,
            lastOut: null,
            late: false,
            earlyDeparture: false,
            clockedIn: false,
            holidayName: null,
            leaveName: null,
            leaveDayPart: null,
        };
        const summary = summariseDays([
            base,
            { ...base, status: "PRESENT", workedMinutes: 480, late: true },
            { ...base, status: "HALF_DAY", workedMinutes: 240, earlyDeparture: true },
            { ...base, status: "ABSENT", workedMinutes: 0 },
            { ...base, status: "INCOMPLETE", workedMinutes: 0 },
            { ...base, status: "WEEKEND", workedMinutes: 0 },
            { ...base, status: "HOLIDAY", workedMinutes: 0 },
            { ...base, status: "PENDING", workedMinutes: 0 },
        ]);
        expect(summary).toMatchObject({
            present: 2,
            halfDay: 1,
            absent: 1,
            incomplete: 1,
            weekends: 1,
            holidays: 1,
            late: 1,
            earlyDepartures: 1,
            workedMinutes: 540 + 480 + 240,
            // Present = full days plus half days counting as 0.5.
            presentEquivalent: 2.5,
            workingDays: 5,
        });
        expect(summary.averageWorkedMinutes).toBe(Math.round((540 + 480 + 240) / 3));
    });
});

describe("workedMinutesOf", () => {
    it("adds up closed sessions and counts an open one up to now", () => {
        const punches = [punch("IN", "09:00"), punch("OUT", "11:00"), punch("IN", "12:00")];
        expect(workedMinutesOf(punches, at("12:30"))).toBe(120 + 30);
        expect(workedMinutesOf(punches, null)).toBe(120);
        expect(workedMinutesOf([], at("12:30"))).toBe(0);
    });
});

describe("evaluateDay with approved leave", () => {
    const full: LeaveOnDay = { name: "Casual leave", dayPart: "FULL" };
    const firstHalf: LeaveOnDay = { name: "Casual leave", dayPart: "FIRST_HALF" };
    const secondHalf: LeaveOnDay = { name: "Casual leave", dayPart: "SECOND_HALF" };

    it("marks a day of full leave as on leave instead of absent, in the past, today or ahead", () => {
        expect(evaluate([], { leave: full })).toMatchObject({
            status: "ON_LEAVE",
            leaveName: "Casual leave",
            leaveDayPart: "FULL",
        });
        expect(evaluate([], { date: "2026-12-10", leave: full }).status).toBe("ON_LEAVE");
        expect(evaluate([], { date: "2026-12-15", leave: full }).status).toBe("ON_LEAVE");
    });

    it("lets holidays and weekly offs win over leave, and keeps leave out of dates outside employment", () => {
        expect(evaluate([], { holiday: "Diwali", leave: full }).status).toBe("HOLIDAY");
        expect(evaluate([], { date: "2026-12-05", leave: full }).status).toBe("WEEKEND");
        expect(evaluate([], { leave: full, employment: { joinDate: "2026-12-02", exitDate: null } }).status).toBe(
            "NOT_EMPLOYED",
        );
    });

    it("still counts work done on a day of leave", () => {
        const worked = evaluate([punch("IN", "09:30"), punch("OUT", "18:30")], { leave: full });
        expect(worked).toMatchObject({ status: "PRESENT", leaveName: "Casual leave" });
    });

    it("expects only half a day on half-day leave", () => {
        const half = [punch("IN", "09:30"), punch("OUT", "14:00")];
        expect(evaluate(half).status).toBe("HALF_DAY");
        expect(evaluate(half, { leave: secondHalf }).status).toBe("PRESENT");
        expect(evaluate([], { leave: firstHalf }).status).toBe("ABSENT");
    });

    it("does not flag lateness on a first-half leave, or a early finish on a second-half leave", () => {
        const afternoon = [punch("IN", "13:30"), punch("OUT", "18:30")];
        expect(evaluate(afternoon).late).toBe(true);
        expect(evaluate(afternoon, { leave: firstHalf }).late).toBe(false);

        const morning = [punch("IN", "09:30"), punch("OUT", "14:00")];
        expect(evaluate(morning).earlyDeparture).toBe(true);
        expect(evaluate(morning, { leave: secondHalf }).earlyDeparture).toBe(false);
    });

    it("counts leave days in the summary without treating them as working days", () => {
        const summary = summariseDays([
            evaluate([], { leave: full }),
            evaluate([punch("IN", "09:30"), punch("OUT", "18:30")]),
        ]);
        expect(summary).toMatchObject({ onLeave: 1, present: 1, absent: 0, workingDays: 1 });
    });
});
