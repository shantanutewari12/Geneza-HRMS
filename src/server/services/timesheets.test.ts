import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { addDays } from "@/features/attendance/utils/ist";
import {
    createGroupSchema,
    createPeriodSchema,
    timesheetEntrySchema,
    updateGroupSchema,
} from "@/features/timesheets/schemas";
import { ConflictError, ForbiddenError } from "@/lib/errors";
import { usersTable } from "@/drizzle/schemas";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import {
    closePeriod,
    createGroup,
    createPeriod,
    createTimesheetEntry,
    decideTimesheet,
    getMyTimesheet,
    getTimesheetSnapshot,
    listGroups,
    listMyEntries,
    listTimesheetsForReview,
    submitTimesheet,
    updateGroup,
    updateTimesheetEntry,
} from "@/server/services/timesheets";
import { decideTimesheetSchema } from "@/features/timesheets/schemas";

let fx: OrgFixture;

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
});

type Roles = Parameters<typeof actorFor>[1];

async function person(overrides: Parameters<typeof addEmployee>[1] = {}, roles: Roles = ["EMPLOYEE"]) {
    const { employee } = await addEmployee(fx, overrides);
    const [user] = await db
        .insert(usersTable)
        .values({ email: employee.workEmail, name: employee.firstName, passwordHash: "not-a-real-hash" })
        .returning();
    const linked = (await updateEmployeeRow(employee.id, { userId: user!.id }))!;
    return { employee: linked, actor: actorFor(linked, roles) };
}

async function team() {
    const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
    const worker = await person({ firstName: "Wes" });
    return { hr, worker };
}

async function openPeriod(
    hr: { actor: ReturnType<typeof actorFor> },
    startDate = "2026-12-01",
    endDate = "2026-12-07",
) {
    return createPeriod({
        actor: hr.actor,
        input: createPeriodSchema.parse({ startDate, endDate }),
    });
}

async function makeProject(hr: { actor: ReturnType<typeof actorFor> }, name = "Platform") {
    return createGroup({
        actor: hr.actor,
        input: createGroupSchema.parse({ name, isActive: true }),
    });
}

const entryInput = (periodId: string, projectId: string, overrides: Record<string, unknown> = {}) =>
    timesheetEntrySchema.parse({
        periodId,
        actualDate: "2026-12-01",
        groupId: projectId,
        invoicable: false,
        itemVal: null,
        fromTime: "09:00",
        toTime: "17:36",
        remarks: "Worked on timesheets",
        ...overrides,
    });

describe("periods and projects", () => {
    it("lets HR create periods with auto labels and close them", async () => {
        const { hr } = await team();
        const period = await openPeriod(hr);
        expect(period).toMatchObject({
            label: "1 WEEK Dec#26",
            startDate: "2026-12-01",
            endDate: "2026-12-07",
            status: "OPEN",
        });

        const closed = await closePeriod({ actor: hr.actor, periodId: period.id });
        expect(closed.status).toBe("CLOSED");

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(
            logs.items
                .map((log) => log.action)
                .filter((action) => action.startsWith("TIMESHEET_"))
                .sort(),
        ).toEqual(["TIMESHEET_PERIOD_CLOSED", "TIMESHEET_PERIOD_CREATED"]);
    });

    it("lets HR create and update projects", async () => {
        const { hr } = await team();
        const created = await createGroup({
            actor: hr.actor,
            input: createGroupSchema.parse({ name: "Platform", isActive: true }),
        });
        const updated = await updateGroup({
            actor: hr.actor,
            input: updateGroupSchema.parse({ groupId: created.id, name: "Platform eng", isActive: false }),
        });
        expect(updated).toMatchObject({ name: "Platform eng", isActive: false });
        expect(await listGroups({ actor: hr.actor, activeOnly: true })).toHaveLength(0);

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(
            logs.items
                .map((log) => log.action)
                .filter((action) => action.startsWith("TIMESHEET_"))
                .sort(),
        ).toEqual(["TIMESHEET_GROUP_CREATED", "TIMESHEET_GROUP_UPDATED"]);
    });

    it("blocks employees from managing periods", async () => {
        const { worker } = await team();
        await expect(
            createPeriod({
                actor: worker.actor,
                input: createPeriodSchema.parse({ startDate: "2026-12-01", endDate: "2026-12-05" }),
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });
});

describe("entries and submit", () => {
    it("creates entries, recalculates totals, and audits", async () => {
        const { hr, worker } = await team();
        const period = await openPeriod(hr);
        const project = await makeProject(hr);
        const entry = await createTimesheetEntry({
            actor: worker.actor,
            input: entryInput(period.id, project.id),
        });
        expect(entry.workMinutes).toBe(516);

        const sheet = await getMyTimesheet({ actor: worker.actor, periodId: period.id });
        expect(sheet.totalMinutes).toBe(516);
        expect(sheet.status).toBe("DRAFT");

        const listed = await listMyEntries({
            actor: worker.actor,
            filter: { periodId: period.id, page: 1, pageSize: 5 },
        });
        expect(listed.total).toBe(1);
        expect(listed.totalMinutes).toBe(516);

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(logs.items.map((log) => log.action)).toContain("TIMESHEET_ENTRY_CREATED");
    });

    it("rejects overlapping entries on the same day", async () => {
        const { hr, worker } = await team();
        const period = await openPeriod(hr);
        const project = await makeProject(hr);
        await createTimesheetEntry({ actor: worker.actor, input: entryInput(period.id, project.id) });
        await expect(
            createTimesheetEntry({
                actor: worker.actor,
                input: entryInput(period.id, project.id, { fromTime: "17:00", toTime: "18:00" }),
            }),
        ).rejects.toThrow(/overlap/i);
    });

    it("allows adjacent ranges and updates without self-overlap", async () => {
        const { hr, worker } = await team();
        const period = await openPeriod(hr);
        const project = await makeProject(hr);
        const first = await createTimesheetEntry({
            actor: worker.actor,
            input: entryInput(period.id, project.id),
        });
        await createTimesheetEntry({
            actor: worker.actor,
            input: entryInput(period.id, project.id, {
                fromTime: "17:36",
                toTime: "18:36",
                remarks: "Overtime",
            }),
        });
        await updateTimesheetEntry({
            actor: worker.actor,
            input: {
                ...entryInput(period.id, project.id, {
                    fromTime: "09:00",
                    toTime: "17:00",
                    remarks: "Adjusted",
                }),
                entryId: first.id,
            },
        });
        const sheet = await getMyTimesheet({ actor: worker.actor, periodId: period.id });
        expect(sheet.totalMinutes).toBe(480 + 60);
    });

    it("submits idempotently and blocks edits after submit", async () => {
        const { hr, worker } = await team();
        const period = await openPeriod(hr);
        const project = await makeProject(hr);
        await createTimesheetEntry({ actor: worker.actor, input: entryInput(period.id, project.id) });

        const first = await submitTimesheet({ actor: worker.actor, periodId: period.id });
        const second = await submitTimesheet({ actor: worker.actor, periodId: period.id });
        expect(first.status).toBe("SUBMITTED");
        expect(second.status).toBe("SUBMITTED");

        await expect(
            createTimesheetEntry({
                actor: worker.actor,
                input: entryInput(period.id, project.id, {
                    actualDate: "2026-12-02",
                    fromTime: "09:00",
                    toTime: "10:00",
                }),
            }),
        ).rejects.toBeInstanceOf(ConflictError);

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(logs.items.filter((log) => log.action === "TIMESHEET_SUBMITTED")).toHaveLength(1);
    });

    it("blocks entries outside the period or when period is closed", async () => {
        const { hr, worker } = await team();
        const period = await openPeriod(hr, "2026-12-01", "2026-12-05");
        const project = await makeProject(hr);
        await expect(
            createTimesheetEntry({
                actor: worker.actor,
                input: entryInput(period.id, project.id, { actualDate: "2026-12-06" }),
            }),
        ).rejects.toThrow(/within the selected period/i);

        await closePeriod({ actor: hr.actor, periodId: period.id });
        await expect(
            createTimesheetEntry({ actor: worker.actor, input: entryInput(period.id, project.id) }),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it("requires a project and item val only when invoicable", async () => {
        const { hr, worker } = await team();
        const period = await openPeriod(hr);
        const project = await makeProject(hr);
        expect(() =>
            timesheetEntrySchema.parse({
                periodId: period.id,
                actualDate: "2026-12-01",
                invoicable: true,
                itemVal: null,
                fromTime: "09:00",
                toTime: "10:00",
            }),
        ).toThrow();
        expect(() =>
            timesheetEntrySchema.parse({
                periodId: period.id,
                actualDate: "2026-12-01",
                groupId: null,
                invoicable: false,
                fromTime: "09:00",
                toTime: "10:00",
            }),
        ).toThrow();

        const entry = await createTimesheetEntry({
            actor: worker.actor,
            input: entryInput(period.id, project.id, {
                invoicable: true,
                itemVal: "INV-1",
                fromTime: "09:00",
                toTime: "10:00",
            }),
        });
        expect(entry.itemVal).toBe("INV-1");
    });

    it("snapshot shows open period minutes", async () => {
        const { hr, worker } = await team();
        const period = await openPeriod(hr, "2026-12-01", addDays("2026-12-01", 6));
        const project = await makeProject(hr);
        await createTimesheetEntry({ actor: worker.actor, input: entryInput(period.id, project.id) });
        const snapshot = await getTimesheetSnapshot({
            actor: worker.actor,
            now: new Date("2026-12-02T03:30:00.000Z"), // IST Dec 2
        });
        expect(snapshot.period?.id).toBe(period.id);
        expect(snapshot.totalMinutes).toBe(516);
        expect(snapshot.status).toBe("DRAFT");
    });
});

describe("timesheet approvals", () => {
    it("lets a manager approve a submitted timesheet for a direct report", async () => {
        const { hr, worker } = await team();
        const manager = await person({ firstName: "Maya" }, ["EMPLOYEE", "MANAGER"]);
        await updateEmployeeRow(worker.employee.id, { managerId: manager.employee.id });

        const period = await openPeriod(hr);
        const project = await makeProject(hr);
        await createTimesheetEntry({ actor: worker.actor, input: entryInput(period.id, project.id) });
        await submitTimesheet({ actor: worker.actor, periodId: period.id });

        const queue = await listTimesheetsForReview({
            actor: manager.actor,
            filter: { status: "SUBMITTED" },
        });
        expect(queue.items).toHaveLength(1);
        expect(queue.items[0]).toMatchObject({ canDecide: true, employeeId: worker.employee.id });

        const decided = await decideTimesheet({
            actor: manager.actor,
            input: decideTimesheetSchema.parse({
                timesheetId: queue.items[0]!.id,
                decision: "APPROVE",
            }),
        });
        expect(decided.status).toBe("APPROVED");

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(logs.items.some((log) => log.action === "TIMESHEET_APPROVED")).toBe(true);
    });

    it("rejects with a note and blocks self-approval", async () => {
        const { hr, worker } = await team();
        const manager = await person({ firstName: "Maya" }, ["EMPLOYEE", "MANAGER"]);
        await updateEmployeeRow(worker.employee.id, { managerId: manager.employee.id });

        const period = await openPeriod(hr);
        const project = await makeProject(hr);
        await createTimesheetEntry({ actor: worker.actor, input: entryInput(period.id, project.id) });
        const submitted = await submitTimesheet({ actor: worker.actor, periodId: period.id });

        await expect(
            decideTimesheet({
                actor: worker.actor,
                input: decideTimesheetSchema.parse({
                    timesheetId: submitted.id,
                    decision: "APPROVE",
                }),
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);

        const rejected = await decideTimesheet({
            actor: manager.actor,
            input: decideTimesheetSchema.parse({
                timesheetId: submitted.id,
                decision: "REJECT",
                note: "Missing project detail",
            }),
        });
        expect(rejected.status).toBe("REJECTED");
    });
});
