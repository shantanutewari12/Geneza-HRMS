import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { istInstant } from "@/features/attendance/utils/ist";
import { punchSchema, requestCorrectionSchema } from "@/features/attendance/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { usersTable } from "@/drizzle/schemas";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import {
    cancelCorrection,
    createHoliday,
    deleteHoliday,
    getAttendanceMonth,
    getDailyRoster,
    getMonthlyReport,
    getTodayState,
    listFlagged,
    listHolidays,
    recordHrCorrection,
    recordPunch,
    requestCorrection,
    reviewCorrection,
    reviewFlaggedPunch,
} from "@/server/services/attendance";

let fx: OrgFixture;
// Thursday 10 December 2026, 09:00 IST.
const NOW = istInstant("2026-12-10", "09:00");
const at = (time: string, date = "2026-12-10") => istInstant(date, time);

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
});

/** An employee with a real user row, because audit entries and corrections reference the acting user. */
async function person(overrides: Parameters<typeof addEmployee>[1] = {}, roles: Parameters<typeof actorFor>[1] = []) {
    const { employee } = await addEmployee(fx, overrides);
    const [user] = await db
        .insert(usersTable)
        .values({ email: employee.workEmail, name: employee.firstName, passwordHash: "not-a-real-hash" })
        .returning();
    const linked = (await updateEmployeeRow(employee.id, { userId: user!.id }))!;
    return { employee: linked, actor: actorFor(linked, roles) };
}

const CHENNAI = { status: "SHARED", latitude: 13.0827, longitude: 80.2707, accuracy: 20 };

/** A punch from a device that shared its location, unless the test says otherwise. */
const punchInput = (kind: "IN" | "OUT", extra: Record<string, unknown> = {}) =>
    punchSchema.parse({ kind, idempotencyKey: crypto.randomUUID(), location: CHENNAI, ...extra });

async function punchAt(actor: ReturnType<typeof actorFor>, kind: "IN" | "OUT", time: string, date = "2026-12-10") {
    return recordPunch({ actor, input: punchInput(kind), now: at(time, date) });
}

/** A full day of punches for someone, e.g. dayOf(actor, "2026-12-09", "09:30", "18:30"). */
async function dayOf(actor: ReturnType<typeof actorFor>, date: string, from: string, to: string) {
    await punchAt(actor, "IN", from, date);
    await punchAt(actor, "OUT", to, date);
}

const correctionInput = (overrides: Record<string, unknown> = {}) =>
    requestCorrectionSchema.parse({
        workDate: "2026-12-09",
        clockInTime: "09:30",
        clockOutTime: "18:30",
        reason: "Forgot to clock out",
        ...overrides,
    });

describe("recordPunch", () => {
    it("records a clock in and clock out on the IST day, using the server clock", async () => {
        const { actor } = await person();
        const clockIn = await punchAt(actor, "IN", "09:31");
        expect(clockIn.punch).toMatchObject({ kind: "IN", workDate: "2026-12-10", source: "WEB", needsReview: false });
        expect(clockIn.punch.punchedAt).toEqual(at("09:31"));

        await punchAt(actor, "OUT", "18:35");
        const today = await getTodayState({ actor, now: at("18:36") });
        expect(today.day).toMatchObject({ status: "PRESENT", workedMinutes: 544, clockedIn: false });
        expect(today.nextKind).toBe("IN");
        expect(today.punches).toHaveLength(2);
    });

    it("does not record attendance until the employee actually punches", async () => {
        const { actor } = await person();
        const today = await getTodayState({ actor, now: at("11:00") });
        expect(today.punches).toHaveLength(0);
        expect(today.nextKind).toBe("IN");
        expect(today.day.status).toBe("PENDING");
    });

    it("is idempotent: re-sending the same key returns the original punch and never records a second", async () => {
        const { actor } = await person();
        const input = punchInput("IN");
        const first = await recordPunch({ actor, input, now: at("09:30") });
        const retry = await recordPunch({ actor, input, now: at("09:45") });

        expect(retry.duplicate).toBe(true);
        expect(retry.punch.id).toBe(first.punch.id);
        const today = await getTodayState({ actor, now: at("10:00") });
        expect(today.punches).toHaveLength(1);
    });

    it("keeps idempotency keys private to each employee", async () => {
        const { actor: a } = await person();
        const { actor: b } = await person();
        const input = punchInput("IN");
        const first = await recordPunch({ actor: a, input, now: at("09:30") });
        const second = await recordPunch({ actor: b, input, now: at("09:30") });
        expect(second.duplicate).toBe(false);
        expect(second.punch.id).not.toBe(first.punch.id);
    });

    it("enforces clock in / clock out alternation and the double-tap gap", async () => {
        const { actor } = await person();
        await expect(punchAt(actor, "OUT", "09:00")).rejects.toThrow(/clock in first/i);
        await punchAt(actor, "IN", "09:30");
        await expect(punchAt(actor, "IN", "10:00")).rejects.toThrow(/already clocked in/i);
        await expect(
            recordPunch({ actor, input: punchInput("OUT"), now: new Date(at("09:30").getTime() + 20_000) }),
        ).rejects.toThrow(/wait/i);
        await expect(punchAt(actor, "OUT", "18:00")).resolves.toBeDefined();
    });

    it("lets only one of two simultaneous punches through", async () => {
        const { actor } = await person();
        const results = await Promise.allSettled([
            recordPunch({ actor, input: punchInput("IN"), now: at("09:30") }),
            recordPunch({ actor, input: punchInput("IN"), now: at("09:30") }),
        ]);
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        const today = await getTodayState({ actor, now: at("10:00") });
        expect(today.punches).toHaveLength(1);
    });

    it("refuses accounts without an employee record and employees who have left", async () => {
        const noRecord = actorFor({ id: "00000000-0000-4000-8000-000000000000", firstName: "Ghost" });
        await expect(
            recordPunch({ actor: { ...noRecord, employeeId: null }, input: punchInput("IN"), now: NOW }),
        ).rejects.toBeInstanceOf(ForbiddenError);

        const { employee, actor } = await person();
        await updateEmployeeRow(employee.id, { status: "EXITED", exitDate: "2026-12-01" });
        await expect(recordPunch({ actor, input: punchInput("IN"), now: NOW })).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("trusts the device time of a recent offline punch, and flags one that synced late", async () => {
        const { actor } = await person();
        const recent = await recordPunch({
            actor,
            input: punchInput("IN", { source: "OFFLINE_SYNC", deviceTime: at("08:55").toISOString() }),
            now: NOW,
        });
        expect(recent.punch.punchedAt).toEqual(at("08:55"));
        expect(recent.punch.needsReview).toBe(false);

        const late = await recordPunch({
            actor,
            input: punchInput("OUT", { source: "OFFLINE_SYNC", deviceTime: at("09:20").toISOString() }),
            now: at("14:00"),
        });
        expect(late.punch).toMatchObject({ needsReview: true, reviewReason: "OFFLINE_DELAY", source: "OFFLINE_SYNC" });
        expect(late.punch.serverReceivedAt).toBeInstanceOf(Date);
    });

    it("falls back to server time and flags a device clock from the future", async () => {
        const { actor } = await person();
        const { punch } = await recordPunch({
            actor,
            input: punchInput("IN", { source: "OFFLINE_SYNC", deviceTime: at("15:00").toISOString() }),
            now: NOW,
        });
        expect(punch.punchedAt).toEqual(NOW);
        expect(punch).toMatchObject({ needsReview: true, reviewReason: "FUTURE_DEVICE_TIME" });
    });

    it("flags a live punch when the device clock disagrees with the server", async () => {
        const { actor } = await person();
        const { punch } = await recordPunch({
            actor,
            input: punchInput("IN", { deviceTime: at("08:00").toISOString() }),
            now: NOW,
        });
        expect(punch).toMatchObject({ needsReview: true, reviewReason: "CLOCK_SKEW", punchedAt: NOW });
    });

    it("stores only the place name for a shared location, never the coordinates, and exposes it on the day view", async () => {
        const { actor } = await person();
        const resolvePlace = vi.fn(async () => ({ city: "Lucknow", state: "Uttar Pradesh", country: "India" }));
        const { punch } = await recordPunch({
            actor,
            input: punchInput("IN"),
            now: at("09:31"),
            resolvePlace,
        });
        expect(resolvePlace).toHaveBeenCalledWith(13.0827, 80.2707);
        expect(punch).toMatchObject({
            locationStatus: "SHARED",
            locationCity: "Lucknow",
            locationState: "Uttar Pradesh",
            locationCountry: "India",
            locationAccuracyM: 20,
            needsReview: false,
        });
        expect(JSON.stringify(punch)).not.toMatch(/13\.0827|80\.2707/);
        expect(Object.keys(punch)).not.toContain("latitude");

        const today = await getTodayState({ actor, now: at("09:32") });
        expect(today.punches[0]?.location).toEqual({
            status: "SHARED",
            city: "Lucknow",
            state: "Uttar Pradesh",
            country: "India",
            accuracyM: 20,
        });
    });

    it("records the punch without a place name when the lookup fails or is not configured", async () => {
        const { actor } = await person();
        const failing = await recordPunch({
            actor,
            input: punchInput("IN"),
            now: at("09:31"),
            resolvePlace: async () => {
                throw new Error("geocoder down");
            },
        });
        expect(failing.punch).toMatchObject({ locationStatus: "SHARED", locationCity: null, needsReview: false });

        const other = await person();
        const none = await recordPunch({ actor: other.actor, input: punchInput("IN"), now: at("09:31") });
        expect(none.punch).toMatchObject({ locationStatus: "SHARED", locationCity: null, locationState: null });
    });

    it("never looks up a place for a punch without a shared location", async () => {
        const { actor } = await person();
        const resolvePlace = vi.fn(async () => ({ city: "Nowhere", state: null, country: null }));
        const { punch } = await recordPunch({
            actor,
            input: punchInput("IN", { location: { status: "DENIED" } }),
            now: at("09:31"),
            resolvePlace,
        });
        expect(resolvePlace).not.toHaveBeenCalled();
        expect(punch).toMatchObject({ locationStatus: "DENIED", locationCity: null });
    });
    it.each(["DENIED", "UNAVAILABLE"] as const)(
        "still records the punch when location is %s, keeps no coordinates and flags it for review",
        async (status) => {
            const { actor } = await person();
            const { punch } = await recordPunch({
                actor,
                input: punchInput("IN", { location: { status } }),
                now: NOW,
            });
            expect(punch).toMatchObject({
                locationStatus: status,
                locationAccuracyM: null,
                needsReview: true,
                reviewReason: "NO_LOCATION",
            });
        },
    );

    it("reports a clock problem ahead of a missing location when both apply", async () => {
        const { actor } = await person();
        const { punch } = await recordPunch({
            actor,
            input: punchInput("IN", { deviceTime: at("08:00").toISOString(), location: { status: "DENIED" } }),
            now: NOW,
        });
        expect(punch.reviewReason).toBe("CLOCK_SKEW");
    });

    it("rejects an offline punch older than a day", async () => {
        const { actor } = await person();
        await expect(
            recordPunch({
                actor,
                input: punchInput("IN", {
                    source: "OFFLINE_SYNC",
                    deviceTime: at("09:00", "2026-12-07").toISOString(),
                }),
                now: NOW,
            }),
        ).rejects.toThrow(/correction/i);
    });

    it("keeps working after a forgotten clock out: the next day starts with a clock in", async () => {
        const { actor } = await person();
        await punchAt(actor, "IN", "09:30", "2026-12-09");
        const next = await punchAt(actor, "IN", "09:30");
        expect(next.punch.workDate).toBe("2026-12-10");
        const today = await getTodayState({ actor, now: at("10:00") });
        expect(today.day.clockedIn).toBe(true);
        expect(today.nextKind).toBe("OUT");
    });
});

describe("getAttendanceMonth", () => {
    it("builds the monthly calendar with statuses, holidays and a summary", async () => {
        const { actor } = await person();
        await createHoliday({ actorUserId: null, input: { date: "2026-12-08", name: "Founders Day" } });
        await dayOf(actor, "2026-12-01", "09:30", "18:30"); // Tue: present
        await dayOf(actor, "2026-12-02", "10:30", "18:30"); // Wed: present, late
        await punchAt(actor, "IN", "09:30", "2026-12-03"); // Thu: forgot to clock out
        // Fri 4 Dec: nothing -> absent

        const month = await getAttendanceMonth({ actor, query: { month: "2026-12" }, now: NOW });
        const byDate = Object.fromEntries(month.days.map((day) => [day.date, day]));

        expect(month.days).toHaveLength(31);
        expect(byDate["2026-12-01"]).toMatchObject({ status: "PRESENT", workedMinutes: 540 });
        expect(byDate["2026-12-02"]).toMatchObject({ status: "PRESENT", late: true });
        expect(byDate["2026-12-03"]?.status).toBe("INCOMPLETE");
        expect(byDate["2026-12-04"]?.status).toBe("ABSENT");
        expect(byDate["2026-12-05"]?.status).toBe("WEEKEND");
        expect(byDate["2026-12-08"]).toMatchObject({ status: "HOLIDAY", holidayName: "Founders Day" });
        expect(byDate["2026-12-10"]?.status).toBe("PENDING"); // today, not clocked in yet
        expect(byDate["2026-12-22"]?.status).toBe("PENDING"); // future

        expect(month.summary).toMatchObject({ present: 2, absent: 3, incomplete: 1, holidays: 1, late: 1 });
        expect(month.days.find((day) => day.date === "2026-12-01")?.punches).toHaveLength(2);
    });

    it("shows days before the joining date as not employed", async () => {
        const { actor } = await person({ dateOfJoining: "2026-12-07" });
        const month = await getAttendanceMonth({ actor, query: { month: "2026-12" }, now: NOW });
        expect(month.days.find((day) => day.date === "2026-12-04")?.status).toBe("NOT_EMPLOYED");
        expect(month.days.find((day) => day.date === "2026-12-08")?.status).toBe("ABSENT");
    });

    it("applies the same scope rules as the rest of the app when looking at someone else", async () => {
        const { employee: lead, actor: leadActor } = await person({}, ["TEAM_LEAD"]);
        const { employee: member } = await person({ teamLeadId: lead.id });
        const { employee: stranger } = await person();
        const { actor: hr } = await person({ departmentId: fx.humanResources.id }, ["HR"]);
        const { actor: plain } = await person();

        await expect(
            getAttendanceMonth({ actor: leadActor, query: { month: "2026-12", employeeId: member.id }, now: NOW }),
        ).resolves.toMatchObject({ employee: { id: member.id } });
        await expect(
            getAttendanceMonth({ actor: leadActor, query: { month: "2026-12", employeeId: stranger.id }, now: NOW }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        await expect(
            getAttendanceMonth({ actor: hr, query: { month: "2026-12", employeeId: stranger.id }, now: NOW }),
        ).resolves.toBeDefined();
        await expect(
            getAttendanceMonth({ actor: plain, query: { month: "2026-12", employeeId: member.id }, now: NOW }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        await expect(
            getAttendanceMonth({
                actor: hr,
                query: { month: "2026-12", employeeId: "99999999-9999-4999-8999-999999999999" },
                now: NOW,
            }),
        ).rejects.toBeInstanceOf(NotFoundError);
    });
});

describe("getDailyRoster and getMonthlyReport", () => {
    async function team() {
        const { employee: manager, actor: managerActor } = await person({}, ["MANAGER"]);
        const { employee: a, actor: aActor } = await person({ managerId: manager.id, firstName: "Asha" });
        const { actor: bActor } = await person({ managerId: manager.id, firstName: "Bala" });
        const { actor: outsider } = await person({ firstName: "Outside" });
        await dayOf(aActor, "2026-12-09", "09:30", "18:30");
        await punchAt(bActor, "IN", "10:30", "2026-12-09");
        await dayOf(outsider, "2026-12-09", "09:30", "18:30");
        return { manager, managerActor, a };
    }

    it("lists only the people in the caller's scope, with status counts", async () => {
        const { managerActor } = await team();
        const roster = await getDailyRoster({ actor: managerActor, query: { date: "2026-12-09" }, now: NOW });

        const names = roster.items.map((item) => item.firstName).sort();
        expect(names).toEqual(["Asha", "Bala", "Test"].sort()); // the manager themself plus their two reports
        expect(roster.items.find((item) => item.firstName === "Asha")?.day.status).toBe("PRESENT");
        expect(roster.items.find((item) => item.firstName === "Bala")?.day.status).toBe("INCOMPLETE");
        expect(roster.counts).toMatchObject({ present: 1, incomplete: 1, absent: 1 });
        expect(roster.total).toBe(3);
    });

    it("gives HR everyone, filters by search, and refuses a plain employee", async () => {
        await team();
        const { actor: hr } = await person({}, ["HR"]);
        const all = await getDailyRoster({ actor: hr, query: { date: "2026-12-09" }, now: NOW });
        expect(all.total).toBe(5);
        const searched = await getDailyRoster({ actor: hr, query: { date: "2026-12-09", search: "asha" }, now: NOW });
        expect(searched.items.map((item) => item.firstName)).toEqual(["Asha"]);

        const { actor: plain } = await person();
        await expect(getDailyRoster({ actor: plain, query: { date: "2026-12-09" }, now: NOW })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });

    it("does not list people who had not joined by that day", async () => {
        const { actor: hr } = await person({}, ["HR"]);
        await person({ dateOfJoining: "2026-12-20", firstName: "Later" });
        const roster = await getDailyRoster({ actor: hr, query: { date: "2026-12-09" }, now: NOW });
        expect(roster.items.map((item) => item.firstName)).not.toContain("Later");
    });

    it("totals a month per employee within scope", async () => {
        const { managerActor } = await team();
        const report = await getMonthlyReport({ actor: managerActor, query: { month: "2026-12" }, now: NOW });
        const asha = report.items.find((item) => item.firstName === "Asha");
        expect(asha?.summary).toMatchObject({ present: 1, incomplete: 0, workedMinutes: 540 });
        expect(report.items.find((item) => item.firstName === "Bala")?.summary.incomplete).toBe(1);
        expect(report.items.map((item) => item.firstName)).not.toContain("Outside");
    });
});

describe("attendance corrections", () => {
    async function setup() {
        const { employee, actor } = await person({ firstName: "Esha" });
        const { employee: hrEmployee, actor: hr } = await person({ firstName: "Hira" }, ["HR"]);
        return { employee, actor, hrEmployee, hr };
    }

    it("lets an employee request a correction for a past day, once per day", async () => {
        const { actor } = await setup();
        const created = await requestCorrection({ actor, input: correctionInput(), now: NOW });
        expect(created).toMatchObject({ status: "PENDING", workDate: "2026-12-09" });
        expect(created.clockIn).toEqual(at("09:30", "2026-12-09"));
        expect(created.clockOut).toEqual(at("18:30", "2026-12-09"));

        await expect(requestCorrection({ actor, input: correctionInput(), now: NOW })).rejects.toBeInstanceOf(
            ConflictError,
        );
        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "ATTENDANCE_CORRECTION_REQUESTED" });
        expect(items).toHaveLength(1);
    });

    it.each([
        ["today (they can still punch)", { workDate: "2026-12-10" }],
        ["a future day", { workDate: "2026-12-11" }],
        ["a day outside the correction window", { workDate: "2026-10-01" }],
        ["a day before they joined", { workDate: "2026-01-05" }],
    ])("refuses a correction for %s", async (_label, change) => {
        const { actor } = await setup();
        await expect(requestCorrection({ actor, input: correctionInput(change), now: NOW })).rejects.toThrow();
    });

    it("applies an approved correction: replaces the day's punches, keeps the history, and audits it", async () => {
        const { employee, actor, hr } = await setup();
        await punchAt(actor, "IN", "09:40", "2026-12-09"); // forgot to clock out
        const request = await requestCorrection({ actor, input: correctionInput(), now: NOW });

        const reviewed = await reviewCorrection({
            actor: hr,
            input: { correctionId: request.id, decision: "APPROVE", note: null },
            now: NOW,
        });
        expect(reviewed.status).toBe("APPROVED");

        const month = await getAttendanceMonth({ actor, query: { month: "2026-12" }, now: NOW });
        const day = month.days.find((entry) => entry.date === "2026-12-09");
        expect(day).toMatchObject({ status: "PRESENT", workedMinutes: 540 });
        expect(day?.punches.map((punch) => punch.source)).toEqual(["CORRECTION", "CORRECTION"]);

        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "ATTENDANCE_CORRECTED" });
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({ entityId: employee.id, actorUserId: hr.userId });
        expect(JSON.stringify(items[0]?.before)).toContain("IN");
    });

    it("lets a regular punch continue normally after a correction", async () => {
        const { actor, hr } = await setup();
        const request = await requestCorrection({ actor, input: correctionInput(), now: NOW });
        await reviewCorrection({
            actor: hr,
            input: { correctionId: request.id, decision: "APPROVE", note: null },
            now: NOW,
        });
        await expect(punchAt(actor, "IN", "09:30")).resolves.toBeDefined();
    });

    it("lets HR reject with a reason, leaving the punches untouched", async () => {
        const { actor, hr } = await setup();
        await punchAt(actor, "IN", "09:40", "2026-12-09");
        const request = await requestCorrection({ actor, input: correctionInput(), now: NOW });
        const reviewed = await reviewCorrection({
            actor: hr,
            input: { correctionId: request.id, decision: "REJECT", note: "Not supported by badge logs" },
            now: NOW,
        });
        expect(reviewed).toMatchObject({ status: "REJECTED", reviewNote: "Not supported by badge logs" });
        const month = await getAttendanceMonth({ actor, query: { month: "2026-12" }, now: NOW });
        expect(month.days.find((entry) => entry.date === "2026-12-09")?.status).toBe("INCOMPLETE");
    });

    it("only lets people with the correct permission review, never your own, and never twice", async () => {
        const { actor, hr } = await setup();
        const { actor: lead } = await person({}, ["TEAM_LEAD"]);
        const request = await requestCorrection({ actor, input: correctionInput(), now: NOW });
        const approve = { correctionId: request.id, decision: "APPROVE" as const, note: null };

        await expect(reviewCorrection({ actor: lead, input: approve, now: NOW })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
        await expect(reviewCorrection({ actor, input: approve, now: NOW })).rejects.toBeInstanceOf(ForbiddenError);

        await reviewCorrection({ actor: hr, input: approve, now: NOW });
        await expect(reviewCorrection({ actor: hr, input: approve, now: NOW })).rejects.toBeInstanceOf(ConflictError);

        const hrOwn = await requestCorrection({ actor: hr, input: correctionInput(), now: NOW });
        await expect(
            reviewCorrection({
                actor: hr,
                input: { correctionId: hrOwn.id, decision: "APPROVE", note: null },
                now: NOW,
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("lets the requester cancel their own pending request, and nobody else", async () => {
        const { actor, hr } = await setup();
        const request = await requestCorrection({ actor, input: correctionInput(), now: NOW });
        await expect(cancelCorrection({ actor: hr, correctionId: request.id })).rejects.toBeInstanceOf(ForbiddenError);
        await expect(cancelCorrection({ actor, correctionId: request.id })).resolves.toMatchObject({
            status: "CANCELLED",
        });
        await expect(cancelCorrection({ actor, correctionId: request.id })).rejects.toBeInstanceOf(ConflictError);
        // A fresh request for the same day is allowed again.
        await expect(requestCorrection({ actor, input: correctionInput(), now: NOW })).resolves.toBeDefined();
    });

    it("lets HR record a correction directly, audited, but not for themselves", async () => {
        const { employee, actor, hr, hrEmployee } = await setup();
        const input = {
            employeeId: employee.id,
            workDate: "2026-12-09",
            clockInTime: "09:30",
            clockOutTime: "18:30",
            reason: "Biometric device was down",
        };
        const result = await recordHrCorrection({ actor: hr, input, now: NOW });
        expect(result.status).toBe("APPROVED");

        const month = await getAttendanceMonth({ actor, query: { month: "2026-12" }, now: NOW });
        expect(month.days.find((entry) => entry.date === "2026-12-09")?.status).toBe("PRESENT");

        await expect(
            recordHrCorrection({ actor: hr, input: { ...input, employeeId: hrEmployee.id }, now: NOW }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        await expect(recordHrCorrection({ actor, input, now: NOW })).rejects.toBeInstanceOf(ForbiddenError);
    });
});

describe("flagged punches", () => {
    it("lists punches that need review and lets HR mark them reviewed", async () => {
        const { actor } = await person();
        const { actor: hr } = await person({}, ["HR"]);
        const { punch } = await recordPunch({
            actor,
            input: punchInput("IN", { deviceTime: at("07:00").toISOString() }),
            now: NOW,
        });

        const before = await listFlagged({ actor: hr, filter: {} });
        expect(before.items.map((item) => item.id)).toEqual([punch.id]);

        await reviewFlaggedPunch({ actor: hr, punchId: punch.id });
        expect((await listFlagged({ actor: hr, filter: {} })).items).toHaveLength(0);
        const withReviewed = await listFlagged({ actor: hr, filter: { includeReviewed: true } });
        expect(withReviewed.items[0]?.reviewedAt).toBeInstanceOf(Date);

        await expect(listFlagged({ actor, filter: {} })).rejects.toBeInstanceOf(ForbiddenError);
        const audit = await listAuditLogs({ offset: 0, limit: 10, action: "ATTENDANCE_PUNCH_REVIEWED" });
        expect(audit.items).toHaveLength(1);
    });
});

describe("holidays", () => {
    it("creates, lists and removes holidays with an audit trail, one per date", async () => {
        const holiday = await createHoliday({ actorUserId: null, input: { date: "2026-12-25", name: "Christmas" } });
        await expect(
            createHoliday({ actorUserId: null, input: { date: "2026-12-25", name: "Other" } }),
        ).rejects.toBeInstanceOf(ConflictError);

        expect(await listHolidays({ year: 2026 })).toHaveLength(1);
        expect(await listHolidays({ year: 2027 })).toHaveLength(0);

        await deleteHoliday({ actorUserId: null, holidayId: holiday.id });
        expect(await listHolidays({ year: 2026 })).toHaveLength(0);
        await expect(deleteHoliday({ actorUserId: null, holidayId: holiday.id })).rejects.toBeInstanceOf(NotFoundError);

        const audit = await listAuditLogs({ offset: 0, limit: 10 });
        expect(audit.items.map((item) => item.action).sort()).toEqual(["HOLIDAY_CREATED", "HOLIDAY_DELETED"]);
    });
});
