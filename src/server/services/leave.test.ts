import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { istInstant } from "@/features/attendance/utils/ist";
import {
    adjustBalanceSchema,
    applyLeaveSchema,
    createLeaveTypeSchema,
    decideLeaveSchema,
    hrRecordLeaveSchema,
    previewLeaveSchema,
    updateLeaveTypeSchema,
} from "@/features/leave/schemas";
import { SAMPLE_LEAVE_TYPES } from "@/features/leave/constants";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { usersTable } from "@/drizzle/schemas";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import { createHoliday, getAttendanceMonth, getDailyRoster } from "@/server/services/attendance";
import {
    adjustBalance,
    applyForLeave,
    cancelLeave,
    createLeaveType,
    decideLeave,
    getBalanceOverview,
    getLeaveCalendar,
    getLeaveSnapshot,
    getMyBalances,
    listApprovedLeaveSpans,
    listLeavesForReview,
    listLeaveTypes,
    listMyLeaves,
    previewLeave,
    recordLeaveForEmployee,
    runCarryForward,
    updateLeaveType,
} from "@/server/services/leave";

let fx: OrgFixture;
// Thursday 10 December 2026, 09:00 IST.
const NOW = istInstant("2026-12-10", "09:00");

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
});

type Roles = Parameters<typeof actorFor>[1];

/** An employee with a real user row, because audit entries reference the acting user. */
async function person(overrides: Parameters<typeof addEmployee>[1] = {}, roles: Roles = ["EMPLOYEE"]) {
    const { employee } = await addEmployee(fx, overrides);
    const [user] = await db
        .insert(usersTable)
        .values({ email: employee.workEmail, name: employee.firstName, passwordHash: "not-a-real-hash" })
        .returning();
    const linked = (await updateEmployeeRow(employee.id, { userId: user!.id }))!;
    return { employee: linked, actor: actorFor(linked, roles) };
}

/** HR, a manager, a team lead and an employee who reports to both. */
async function team() {
    const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
    const manager = await person({ firstName: "Maya" }, ["EMPLOYEE", "MANAGER"]);
    const lead = await person({ firstName: "Leo", managerId: manager.employee.id }, ["EMPLOYEE", "TEAM_LEAD"]);
    const worker = await person({
        firstName: "Wes",
        managerId: manager.employee.id,
        teamLeadId: lead.employee.id,
    });
    return { hr, manager, lead, worker };
}

type TypeOverrides = Partial<ReturnType<typeof createLeaveTypeSchema.parse>>;

const typeInput = (overrides: TypeOverrides = {}) =>
    createLeaveTypeSchema.parse({
        code: "CL",
        name: "Casual leave",
        description: null,
        annualDays: 12,
        carryForwardMax: 0,
        isPaid: true,
        allowHalfDay: true,
        countNonWorkingDays: false,
        minNoticeDays: 0,
        maxPastDays: 0,
        maxConsecutiveDays: null,
        applicableGender: null,
        isActive: true,
        ...overrides,
    });

async function makeType(hr: { actor: ReturnType<typeof actorFor> }, overrides: TypeOverrides = {}) {
    return createLeaveType({ actor: hr.actor, input: typeInput(overrides) });
}

const applyInput = (leaveTypeId: string, overrides: Record<string, unknown> = {}) =>
    applyLeaveSchema.parse({
        leaveTypeId,
        startDate: "2026-12-14",
        endDate: "2026-12-14",
        reason: "Family function",
        ...overrides,
    });

const apply = (actor: ReturnType<typeof actorFor>, leaveTypeId: string, overrides: Record<string, unknown> = {}) =>
    applyForLeave({ actor, input: applyInput(leaveTypeId, overrides), now: NOW });

const decide = (
    actor: ReturnType<typeof actorFor>,
    requestId: string,
    decision: "APPROVE" | "REJECT" = "APPROVE",
    note?: string,
) => decideLeave({ actor, input: decideLeaveSchema.parse({ requestId, decision, note }) });

const balanceOf = async (actor: ReturnType<typeof actorFor>, code = "CL") => {
    const { balances } = await getMyBalances({ actor, now: NOW });
    return balances.find((balance) => balance.code === code)!;
};

describe("leave types", () => {
    it("lets HR create, update and list types, and audits both", async () => {
        const { hr } = await team();
        const created = await makeType(hr);
        expect(created).toMatchObject({ code: "CL", annualDays: 12, isActive: true });

        const updated = await updateLeaveType({
            actor: hr.actor,
            input: updateLeaveTypeSchema.parse({ ...typeInput({ annualDays: 14 }), leaveTypeId: created.id }),
        });
        expect(updated.annualDays).toBe(14);
        expect((await listLeaveTypes()).map((type) => type.code)).toEqual(["CL"]);

        const logs = await listAuditLogs({ entityType: "leave_type", limit: 10, offset: 0 });
        expect(logs.items.map((log) => log.action).sort()).toEqual(["LEAVE_TYPE_CREATED", "LEAVE_TYPE_UPDATED"]);
        const change = logs.items.find((log) => log.action === "LEAVE_TYPE_UPDATED")!;
        expect(change.before).toMatchObject({ annualDays: 12 });
        expect(change.after).toMatchObject({ annualDays: 14 });
    });

    it("rejects duplicate codes and anyone without permission", async () => {
        const { hr, worker } = await team();
        await makeType(hr);
        await expect(makeType(hr)).rejects.toBeInstanceOf(ConflictError);
        await expect(makeType(worker)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("can create every sample type", async () => {
        const { hr } = await team();
        for (const sample of SAMPLE_LEAVE_TYPES) {
            await createLeaveType({
                actor: hr.actor,
                input: createLeaveTypeSchema.parse(sample),
            });
        }
        expect(await listLeaveTypes()).toHaveLength(SAMPLE_LEAVE_TYPES.length);
    });

    it("hides retired types from the active list", async () => {
        const { hr } = await team();
        const created = await makeType(hr);
        await updateLeaveType({
            actor: hr.actor,
            input: updateLeaveTypeSchema.parse({ ...typeInput({ isActive: false }), leaveTypeId: created.id }),
        });
        expect(await listLeaveTypes({ activeOnly: true })).toHaveLength(0);
        expect(await listLeaveTypes()).toHaveLength(1);
    });
});

describe("balances", () => {
    it("gives a full year to someone who joined before it and fixes it in place", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        expect(await balanceOf(worker.actor)).toMatchObject({ total: 12, used: 0, pending: 0, available: 12 });

        // Changing the type later does not move a balance that has already been fixed.
        await updateLeaveType({
            actor: hr.actor,
            input: updateLeaveTypeSchema.parse({ ...typeInput({ annualDays: 20 }), leaveTypeId: cl.id }),
        });
        expect((await balanceOf(worker.actor)).total).toBe(12);
    });

    it("prorates the first year for someone who joins part-way through", async () => {
        const { hr } = await team();
        await makeType(hr);
        const joiner = await person({ dateOfJoining: "2026-07-01" });
        // July to December is six of twelve months.
        expect((await balanceOf(joiner.actor)).total).toBe(6);
    });

    it("shows pending and approved days, and keeps a type with no allowance unlimited", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const lop = await makeType(hr, { code: "LOP", name: "Loss of pay", annualDays: null, isPaid: false });

        const request = await apply(worker.actor, cl.id, { endDate: "2026-12-15" });
        expect(await balanceOf(worker.actor)).toMatchObject({ pending: 2, used: 0, available: 10 });

        await decide(manager.actor, request.id);
        expect(await balanceOf(worker.actor)).toMatchObject({ pending: 0, used: 2, available: 10 });

        await apply(worker.actor, lop.id, { startDate: "2026-12-16", endDate: "2026-12-17" });
        expect(await balanceOf(worker.actor, "LOP")).toMatchObject({ unlimited: true, pending: 2 });
    });

    it("only offers types that apply to the employee", async () => {
        const { hr, worker } = await team();
        await makeType(hr);
        await makeType(hr, { code: "ML", name: "Maternity leave", annualDays: 182, applicableGender: "FEMALE" });
        const { balances } = await getMyBalances({ actor: worker.actor, now: NOW });
        expect(balances.map((balance) => balance.code)).not.toContain("ML");
    });
});

describe("applying and previewing", () => {
    it("creates a pending request and counts only working days", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        await createHoliday({
            actorUserId: hr.actor.userId,
            input: { date: "2026-12-16", name: "Mid-week holiday" },
        });

        // Mon 14 to Fri 18, with Wednesday a holiday: four working days.
        const request = await apply(worker.actor, cl.id, { endDate: "2026-12-18" });
        expect(request).toMatchObject({ status: "PENDING", days: 4, employeeId: worker.employee.id });

        // Across a weekend: Fri 18 to Mon 21 is two working days.
        const second = await apply(worker.actor, cl.id, { startDate: "2026-12-21", endDate: "2026-12-22" });
        expect(second.days).toBe(2);
    });

    it("counts weekends and holidays for types that ask for it", async () => {
        const { hr, worker } = await team();
        const maternity = await makeType(hr, {
            code: "ML",
            name: "Maternity leave",
            annualDays: 182,
            countNonWorkingDays: true,
        });
        const request = await apply(worker.actor, maternity.id, { startDate: "2026-12-14", endDate: "2026-12-20" });
        expect(request.days).toBe(7);
    });

    it("counts a half day as half a day", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id, { dayPart: "FIRST_HALF" });
        expect(request.days).toBe(0.5);
        expect((await balanceOf(worker.actor)).pending).toBe(0.5);
    });

    it("rejects half days where the type does not allow them", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr, { allowHalfDay: false });
        await expect(apply(worker.actor, cl.id, { dayPart: "FIRST_HALF" })).rejects.toThrow(/half day/i);
    });

    it("rejects leave on days that are not working days", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        await expect(apply(worker.actor, cl.id, { startDate: "2026-12-12", endDate: "2026-12-13" })).rejects.toThrow(
            /no working days/i,
        );
    });

    it("enforces notice, back-dating and the longest single request", async () => {
        const { hr, worker } = await team();
        const casual = await makeType(hr);
        const earned = await makeType(hr, {
            code: "EL",
            name: "Earned leave",
            annualDays: 15,
            minNoticeDays: 3,
            maxConsecutiveDays: 3,
        });
        await expect(
            apply(worker.actor, earned.id, { startDate: "2026-12-11", endDate: "2026-12-11" }),
        ).rejects.toThrow(/notice/i);
        await expect(
            apply(worker.actor, casual.id, { startDate: "2026-12-09", endDate: "2026-12-09" }),
        ).rejects.toThrow(/in the past/i);
        await expect(
            apply(worker.actor, earned.id, { startDate: "2026-12-14", endDate: "2026-12-18" }),
        ).rejects.toThrow(/more than 3 days/i);
        expect(await apply(worker.actor, earned.id, { endDate: "2026-12-16" })).toMatchObject({ days: 3 });
    });

    it("rejects a retired type and a type for another gender", async () => {
        const { hr, worker } = await team();
        const retired = await makeType(hr, { isActive: false });
        const ml = await makeType(hr, { code: "ML", name: "Maternity leave", applicableGender: "FEMALE" });
        await expect(apply(worker.actor, retired.id)).rejects.toThrow(/not available/i);
        await expect(apply(worker.actor, ml.id)).rejects.toThrow(/does not apply/i);
    });

    it("rejects dates before the employee joined", async () => {
        const { hr } = await team();
        const cl = await makeType(hr);
        const joiner = await person({ dateOfJoining: "2026-12-20" });
        await expect(apply(joiner.actor, cl.id)).rejects.toThrow(/before you joined/i);
    });

    it("validates the balance and says how much is left", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr, { annualDays: 2 });
        await apply(worker.actor, cl.id, { startDate: "2026-12-14", endDate: "2026-12-14" });
        await expect(apply(worker.actor, cl.id, { startDate: "2026-12-16", endDate: "2026-12-17" })).rejects.toThrow(
            /1 day available and this request needs 2/i,
        );
        expect(await apply(worker.actor, cl.id, { startDate: "2026-12-16", endDate: "2026-12-16" })).toMatchObject({
            days: 1,
        });
        await expect(apply(worker.actor, cl.id, { startDate: "2026-12-17", endDate: "2026-12-17" })).rejects.toThrow(
            /0 days available/i,
        );
    });

    it("detects overlap with pending and approved leave, but not with rejected or cancelled leave", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const first = await apply(worker.actor, cl.id, { startDate: "2026-12-14", endDate: "2026-12-16" });
        await expect(
            apply(worker.actor, cl.id, { startDate: "2026-12-16", endDate: "2026-12-17" }),
        ).rejects.toBeInstanceOf(ConflictError);

        await decide(manager.actor, first.id);
        await expect(apply(worker.actor, cl.id, { startDate: "2026-12-15", endDate: "2026-12-15" })).rejects.toThrow(
            /approved leave/i,
        );

        await cancelLeave({ actor: worker.actor, requestId: first.id, now: NOW });
        const again = await apply(worker.actor, cl.id, { startDate: "2026-12-15", endDate: "2026-12-15" });
        await decide(manager.actor, again.id, "REJECT", "Release freeze");
        expect(await apply(worker.actor, cl.id, { startDate: "2026-12-15", endDate: "2026-12-15" })).toMatchObject({
            status: "PENDING",
        });
    });

    it("lets the two halves of one day be taken separately but not twice", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        await apply(worker.actor, cl.id, { dayPart: "FIRST_HALF" });
        await expect(apply(worker.actor, cl.id, { dayPart: "FIRST_HALF" })).rejects.toBeInstanceOf(ConflictError);
        await expect(apply(worker.actor, cl.id)).rejects.toBeInstanceOf(ConflictError);
        expect(await apply(worker.actor, cl.id, { dayPart: "SECOND_HALF" })).toMatchObject({ days: 0.5 });
    });

    it("never lets two simultaneous requests both pass the balance and overlap checks", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr, { annualDays: 1 });
        const results = await Promise.allSettled([
            apply(worker.actor, cl.id, { startDate: "2026-12-14", endDate: "2026-12-14" }),
            apply(worker.actor, cl.id, { startDate: "2026-12-15", endDate: "2026-12-15" }),
            apply(worker.actor, cl.id, { startDate: "2026-12-14", endDate: "2026-12-14" }),
        ]);
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        expect((await balanceOf(worker.actor)).available).toBe(0);
    });

    it("previews without creating anything, and reports problems instead of throwing", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr, { annualDays: 3 });
        const preview = await previewLeave({
            actor: worker.actor,
            input: previewLeaveSchema.parse({ leaveTypeId: cl.id, startDate: "2026-12-14", endDate: "2026-12-15" }),
            now: NOW,
        });
        expect(preview).toEqual({ ok: true, days: 2, remainingAfter: 1, typeName: "Casual leave" });

        const tooLong = await previewLeave({
            actor: worker.actor,
            input: previewLeaveSchema.parse({ leaveTypeId: cl.id, startDate: "2026-12-14", endDate: "2026-12-18" }),
            now: NOW,
        });
        expect(tooLong).toMatchObject({ ok: false });
        expect((await listMyLeaves({ actor: worker.actor, filter: {} })).total).toBe(0);
    });

    it("writes an audit entry for the application", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id);
        const logs = await listAuditLogs({ entityId: request.id, limit: 10, offset: 0 });
        expect(logs.items).toHaveLength(1);
        expect(logs.items[0]).toMatchObject({ action: "LEAVE_REQUESTED", actorUserId: worker.actor.userId });
    });
});

describe("approval workflow", () => {
    it("lets the reporting manager approve, and records who decided and when", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id, { endDate: "2026-12-15" });
        const decided = await decide(manager.actor, request.id, "APPROVE", "Enjoy");
        expect(decided).toMatchObject({
            status: "APPROVED",
            decidedByUserId: manager.actor.userId,
            decisionNote: "Enjoy",
        });
        expect(decided.decidedAt).toBeInstanceOf(Date);

        const logs = await listAuditLogs({ entityId: request.id, action: "LEAVE_APPROVED", limit: 5, offset: 0 });
        expect(logs.items).toHaveLength(1);
        expect(logs.items[0]!.actorUserId).toBe(manager.actor.userId);
    });

    it("requires a reason to reject, and audits the rejection", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id);
        expect(decideLeaveSchema.safeParse({ requestId: request.id, decision: "REJECT" }).success).toBe(false);
        expect(decideLeaveSchema.safeParse({ requestId: request.id, decision: "REJECT", note: "no" }).success).toBe(
            false,
        );

        const rejected = await decide(manager.actor, request.id, "REJECT", "Needed for the release");
        expect(rejected).toMatchObject({ status: "REJECTED", decisionNote: "Needed for the release" });
        expect((await balanceOf(worker.actor)).available).toBe(12);
        const logs = await listAuditLogs({ entityId: request.id, action: "LEAVE_REJECTED", limit: 5, offset: 0 });
        expect(logs.items).toHaveLength(1);
    });

    it("lets a team lead approve short leave only", async () => {
        const { hr, lead, worker } = await team();
        const cl = await makeType(hr);
        const short = await apply(worker.actor, cl.id, { endDate: "2026-12-15" });
        const long = await apply(worker.actor, cl.id, { startDate: "2026-12-16", endDate: "2026-12-18" });

        expect((await decide(lead.actor, short.id)).status).toBe("APPROVED");
        await expect(decide(lead.actor, long.id)).rejects.toThrow(/up to 2 days/i);
    });

    it("lets HR approve anyone, and the CTO only within their own scope", async () => {
        const { hr, worker } = await team();
        const cto = await person({ firstName: "Cato" }, ["EMPLOYEE", "CTO"]);
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id);
        // The CTO can see everyone but only approves for the team and departments they head.
        await expect(decide(cto.actor, request.id)).rejects.toBeInstanceOf(ForbiddenError);
        expect((await decide(hr.actor, request.id)).status).toBe("APPROVED");
    });

    it("never lets anyone decide their own request, even HR or a manager", async () => {
        const { hr, manager } = await team();
        const cl = await makeType(hr);
        const hrOwn = await apply(hr.actor, cl.id);
        await expect(decide(hr.actor, hrOwn.id)).rejects.toThrow(/your own/i);

        const managerOwn = await apply(manager.actor, cl.id);
        await expect(decide(manager.actor, managerOwn.id)).rejects.toBeInstanceOf(ForbiddenError);
        await expect(decide(hr.actor, managerOwn.id)).resolves.toMatchObject({ status: "APPROVED" });
    });

    it("keeps approvers inside their own scope", async () => {
        const { hr, worker } = await team();
        const outsider = await person({ firstName: "Otto" }, ["EMPLOYEE", "MANAGER"]);
        const colleague = await person({ firstName: "Cora" });
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id);
        await expect(decide(outsider.actor, request.id)).rejects.toBeInstanceOf(ForbiddenError);
        await expect(decide(colleague.actor, request.id)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("lets the head of a department approve for it", async () => {
        const { hr } = await team();
        const head = await person({ firstName: "Hank" }, ["EMPLOYEE", "MANAGER"]);
        const cl = await makeType(hr);
        const member = await person({ firstName: "Mina" });
        const request = await apply(member.actor, cl.id);
        const asHead = actorFor(head.employee, ["EMPLOYEE", "MANAGER"], [fx.engineering.id]);
        expect((await decide(asHead, request.id)).status).toBe("APPROVED");
    });

    it("cannot decide a request twice, or one that does not exist", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id);
        await decide(manager.actor, request.id);
        await expect(decide(manager.actor, request.id, "REJECT", "Changed my mind")).rejects.toBeInstanceOf(
            ConflictError,
        );
        await expect(decide(manager.actor, crypto.randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    });

    it("re-checks the balance on approval", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr, { annualDays: 2 });
        const request = await apply(worker.actor, cl.id, { endDate: "2026-12-15" });
        // HR takes the days back while the request is waiting.
        await adjustBalance({
            actor: hr.actor,
            input: adjustBalanceSchema.parse({
                employeeId: worker.employee.id,
                leaveTypeId: cl.id,
                year: 2026,
                days: -1,
                reason: "Correction after audit",
            }),
        });
        await expect(decide(manager.actor, request.id)).rejects.toThrow(/no longer has enough/i);
        expect((await decide(manager.actor, request.id, "REJECT", "Not enough balance left")).status).toBe("REJECTED");
    });

    it("lists requests for approvers with who can decide, and hides own and out-of-scope requests", async () => {
        const { hr, manager, lead, worker } = await team();
        const cl = await makeType(hr);
        const outsider = await person({ firstName: "Otto" });
        await apply(outsider.actor, cl.id);
        await apply(manager.actor, cl.id);
        await apply(worker.actor, cl.id, { startDate: "2026-12-15", endDate: "2026-12-17" });

        const forManager = await listLeavesForReview({ actor: manager.actor, filter: {} });
        expect(forManager.items.map((item) => item.employeeName)).toEqual(["Wes Person"]);
        expect(forManager.items[0]).toMatchObject({ canDecide: true, blockedReason: null });

        const forLead = await listLeavesForReview({ actor: lead.actor, filter: {} });
        expect(forLead.items[0]).toMatchObject({ canDecide: false });
        expect(forLead.items[0]!.blockedReason).toMatch(/up to 2 days/i);

        const forHr = await listLeavesForReview({ actor: hr.actor, filter: {} });
        expect(forHr.items).toHaveLength(3);

        await expect(listLeavesForReview({ actor: worker.actor, filter: {} })).rejects.toBeInstanceOf(ForbiddenError);
    });
});

describe("cancelling", () => {
    it("lets the owner cancel pending leave, which gives the days back", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id, { endDate: "2026-12-15" });
        const cancelled = await cancelLeave({ actor: worker.actor, requestId: request.id, now: NOW });
        expect(cancelled.status).toBe("CANCELLED");
        expect((await balanceOf(worker.actor)).available).toBe(12);
        const logs = await listAuditLogs({ entityId: request.id, action: "LEAVE_CANCELLED", limit: 5, offset: 0 });
        expect(logs.items).toHaveLength(1);
    });

    it("lets the owner cancel approved leave only before it starts", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr, { maxPastDays: 5 });
        const future = await apply(worker.actor, cl.id);
        await decide(manager.actor, future.id);
        expect((await cancelLeave({ actor: worker.actor, requestId: future.id, now: NOW })).status).toBe("CANCELLED");

        const today = await apply(worker.actor, cl.id, { startDate: "2026-12-10", endDate: "2026-12-10" });
        await decide(manager.actor, today.id);
        await expect(cancelLeave({ actor: worker.actor, requestId: today.id, now: NOW })).rejects.toThrow(
            /only be cancelled by HR/i,
        );
        expect((await cancelLeave({ actor: hr.actor, requestId: today.id, now: NOW })).status).toBe("CANCELLED");
    });

    it("does not let anyone else cancel it, or cancel a closed request", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const request = await apply(worker.actor, cl.id);
        await expect(cancelLeave({ actor: manager.actor, requestId: request.id, now: NOW })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
        await cancelLeave({ actor: worker.actor, requestId: request.id, now: NOW });
        await expect(cancelLeave({ actor: worker.actor, requestId: request.id, now: NOW })).rejects.toBeInstanceOf(
            ConflictError,
        );
        await expect(cancelLeave({ actor: worker.actor, requestId: crypto.randomUUID() })).rejects.toBeInstanceOf(
            NotFoundError,
        );
    });
});

describe("history", () => {
    it("lists only my own requests, newest first, with a status filter", async () => {
        const { hr, manager, worker, lead } = await team();
        const cl = await makeType(hr);
        const first = await apply(worker.actor, cl.id, { startDate: "2026-12-14", endDate: "2026-12-14" });
        await apply(worker.actor, cl.id, { startDate: "2026-12-15", endDate: "2026-12-15" });
        await apply(lead.actor, cl.id);
        await decide(manager.actor, first.id);

        const all = await listMyLeaves({ actor: worker.actor, filter: {} });
        expect(all.total).toBe(2);
        expect(all.items.every((item) => item.employeeId === worker.employee.id)).toBe(true);

        const approved = await listMyLeaves({ actor: worker.actor, filter: { status: "APPROVED" } });
        expect(approved.items.map((item) => item.id)).toEqual([first.id]);
    });
});

describe("HR actions", () => {
    const record = (actor: ReturnType<typeof actorFor>, employeeId: string, leaveTypeId: string, extra = {}) =>
        recordLeaveForEmployee({
            actor,
            input: hrRecordLeaveSchema.parse({
                employeeId,
                leaveTypeId,
                startDate: "2026-12-07",
                endDate: "2026-12-08",
                reason: "Agreed by phone",
                ...extra,
            }),
            now: NOW,
        });

    it("records leave on someone's behalf as approved, including back-dated leave, and audits it", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        const request = await record(hr.actor, worker.employee.id, cl.id);
        expect(request).toMatchObject({ status: "APPROVED", days: 2, recordedByHr: true });
        expect((await balanceOf(worker.actor)).used).toBe(2);

        const logs = await listAuditLogs({ entityId: request.id, limit: 5, offset: 0 });
        expect(logs.items[0]).toMatchObject({ action: "LEAVE_RECORDED_BY_HR", actorUserId: hr.actor.userId });
    });

    it("still applies the balance, overlap and type rules", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr, { annualDays: 1 });
        await expect(record(hr.actor, worker.employee.id, cl.id)).rejects.toThrow(/1 day available/i);
        await record(hr.actor, worker.employee.id, cl.id, { endDate: "2026-12-07" });
        await expect(record(hr.actor, worker.employee.id, cl.id, { endDate: "2026-12-07" })).rejects.toBeInstanceOf(
            ConflictError,
        );
    });

    it("is for HR only, and never for themselves", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        await expect(record(manager.actor, worker.employee.id, cl.id)).rejects.toBeInstanceOf(ForbiddenError);
        await expect(record(hr.actor, hr.employee.id, cl.id)).rejects.toThrow(/yourself/i);
        await expect(record(hr.actor, crypto.randomUUID(), cl.id)).rejects.toBeInstanceOf(NotFoundError);
    });

    it("adjusts a balance with a reason and an audit trail", async () => {
        const { hr, worker } = await team();
        const cl = await makeType(hr);
        await adjustBalance({
            actor: hr.actor,
            input: adjustBalanceSchema.parse({
                employeeId: worker.employee.id,
                leaveTypeId: cl.id,
                year: 2026,
                days: 3,
                reason: "Compensatory off for weekend support",
            }),
        });
        expect(await balanceOf(worker.actor)).toMatchObject({ total: 15, adjustment: 3, available: 15 });

        const logs = await listAuditLogs({
            entityType: "employee",
            entityId: worker.employee.id,
            action: "LEAVE_BALANCE_ADJUSTED",
            limit: 5,
            offset: 0,
        });
        expect(logs.items).toHaveLength(1);
        expect(logs.items[0]!.after).toMatchObject({ change: 3, reason: "Compensatory off for weekend support" });
        expect(logs.items[0]!.before).toMatchObject({ adjustment: 0 });
    });

    it("will not adjust below what has been taken, for yourself, for unlimited types, or without permission", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr, { annualDays: 2 });
        const lop = await makeType(hr, { code: "LOP", name: "Loss of pay", annualDays: null });
        await record(hr.actor, worker.employee.id, cl.id);

        const adjust = (actor: ReturnType<typeof actorFor>, employeeId: string, leaveTypeId: string, days: number) =>
            adjustBalance({
                actor,
                input: adjustBalanceSchema.parse({ employeeId, leaveTypeId, year: 2026, days, reason: "Correction" }),
            });
        await expect(adjust(hr.actor, worker.employee.id, cl.id, -1)).rejects.toBeInstanceOf(ConflictError);
        await expect(adjust(hr.actor, hr.employee.id, cl.id, 1)).rejects.toThrow(/your own/i);
        await expect(adjust(hr.actor, worker.employee.id, lop.id, 1)).rejects.toThrow(/no balance/i);
        await expect(adjust(manager.actor, worker.employee.id, cl.id, 1)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("carries unused days forward up to the limit, and can be run again safely", async () => {
        const { hr, manager, worker } = await team();
        const earned = await makeType(hr, { code: "EL", name: "Earned leave", annualDays: 15, carryForwardMax: 10 });
        const cl = await makeType(hr);
        await record(hr.actor, worker.employee.id, earned.id, { endDate: "2026-12-07" });

        const first = await runCarryForward({ actor: hr.actor, input: { fromYear: 2026 }, now: NOW });
        // Fourteen unused days, capped at ten. Casual leave does not carry forward.
        expect(first.days).toBeGreaterThanOrEqual(10);
        const next = await getMyBalances({ actor: worker.actor, year: 2027, now: NOW });
        expect(next.balances.find((balance) => balance.code === "EL")).toMatchObject({
            carriedForward: 10,
            total: 25,
        });
        expect(next.balances.find((balance) => balance.code === "CL")).toMatchObject({ carriedForward: 0 });

        const second = await runCarryForward({ actor: hr.actor, input: { fromYear: 2026 }, now: NOW });
        expect(second.days).toBe(first.days);
        expect(
            (await getMyBalances({ actor: worker.actor, year: 2027, now: NOW })).balances.find((b) => b.code === "EL"),
        ).toMatchObject({ carriedForward: 10, total: 25 });
        expect(cl.id).toBeTruthy();

        const logs = await listAuditLogs({ action: "LEAVE_CARRIED_FORWARD", limit: 5, offset: 0 });
        expect(logs.items).toHaveLength(2);

        await expect(
            runCarryForward({ actor: manager.actor, input: { fromYear: 2026 }, now: NOW }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        await expect(runCarryForward({ actor: hr.actor, input: { fromYear: 2027 }, now: NOW })).rejects.toThrow(
            /this year or an earlier/i,
        );
    });
});

describe("balance overview", () => {
    it("shows everyone HR may see, including people with no balance row yet", async () => {
        const { hr, manager, lead, worker } = await team();
        await makeType(hr);
        const asHr = await getBalanceOverview({ actor: hr.actor, query: { year: 2026 } });
        expect(asHr.total).toBe(4);
        const wes = asHr.items.find((item) => item.id === worker.employee.id)!;
        expect(JSON.stringify(wes.balances)).toContain("Casual leave");

        const asManager = await getBalanceOverview({ actor: manager.actor, query: { year: 2026 } });
        expect(asManager.items.map((item) => item.id).sort()).toEqual(
            [worker.employee.id, lead.employee.id, manager.employee.id].sort(),
        );
        await expect(getBalanceOverview({ actor: worker.actor, query: { year: 2026 } })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });
});

describe("calendar and dashboard", () => {
    it("shows colleagues' leave by name and dates only, and the details to those who may see them", async () => {
        const { hr, manager, lead, worker } = await team();
        const cl = await makeType(hr);
        const peer = await person({ firstName: "Pia" });
        const request = await apply(worker.actor, cl.id);
        await decide(manager.actor, request.id);

        const asPeer = await getLeaveCalendar({ actor: peer.actor, query: { month: "2026-12" } });
        expect(asPeer.leaves).toHaveLength(1);
        expect(asPeer.leaves[0]).toMatchObject({
            employeeName: "Wes Person",
            startDate: "2026-12-14",
            leaveTypeCode: null,
            leaveTypeName: null,
            days: null,
            isSelf: false,
        });

        const asManager = await getLeaveCalendar({ actor: manager.actor, query: { month: "2026-12" } });
        expect(asManager.leaves[0]).toMatchObject({ leaveTypeCode: "CL", days: 1 });
        const asSelf = await getLeaveCalendar({ actor: worker.actor, query: { month: "2026-12" } });
        expect(asSelf.leaves[0]).toMatchObject({ leaveTypeCode: "CL", isSelf: true });
        const asLead = await getLeaveCalendar({ actor: lead.actor, query: { month: "2026-12" } });
        expect(asLead.leaves[0]).toMatchObject({ leaveTypeCode: "CL" });
    });

    it("shows pending requests only to the person and their approvers, and never leaks other departments", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const peer = await person({ firstName: "Pia" });
        const stranger = await person({ firstName: "Sam", departmentId: fx.humanResources.id });
        await apply(worker.actor, cl.id);

        expect((await getLeaveCalendar({ actor: peer.actor, query: { month: "2026-12" } })).leaves).toHaveLength(0);
        expect((await getLeaveCalendar({ actor: stranger.actor, query: { month: "2026-12" } })).leaves).toHaveLength(0);
        expect((await getLeaveCalendar({ actor: manager.actor, query: { month: "2026-12" } })).leaves).toHaveLength(1);
        expect((await getLeaveCalendar({ actor: worker.actor, query: { month: "2026-12" } })).leaves).toHaveLength(1);
    });

    it("includes holidays for the month", async () => {
        const { hr, worker } = await team();
        await createHoliday({ actorUserId: hr.actor.userId, input: { date: "2026-12-25", name: "Christmas" } });
        const calendar = await getLeaveCalendar({ actor: worker.actor, query: { month: "2026-12" } });
        expect(calendar.holidays).toEqual([{ date: "2026-12-25", name: "Christmas" }]);
    });

    it("builds the dashboard snapshot: balances, waiting approvals and who is out soon", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const approved = await apply(worker.actor, cl.id);
        await decide(manager.actor, approved.id);
        await apply(worker.actor, cl.id, { startDate: "2026-12-16", endDate: "2026-12-16" });

        const asManager = await getLeaveSnapshot({ actor: manager.actor, now: NOW });
        expect(asManager.pendingApprovals).toBe(1);
        expect(asManager.upcoming.map((item) => item.employeeName)).toEqual(["Wes Person"]);
        expect(asManager.balances).toHaveLength(1);

        const asWorker = await getLeaveSnapshot({ actor: worker.actor, now: NOW });
        expect(asWorker.pendingApprovals).toBeNull();
        expect(asWorker.balances[0]).toMatchObject({ used: 1, pending: 1, available: 10 });
    });

    it("hands attendance the approved spans only", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const approved = await apply(worker.actor, cl.id, { endDate: "2026-12-15" });
        await decide(manager.actor, approved.id);
        await apply(worker.actor, cl.id, { startDate: "2026-12-16", endDate: "2026-12-16" });

        const spans = await listApprovedLeaveSpans({
            employeeIds: [worker.employee.id],
            from: "2026-12-01",
            to: "2026-12-31",
        });
        expect(spans).toEqual([
            {
                employeeId: worker.employee.id,
                startDate: "2026-12-14",
                endDate: "2026-12-15",
                dayPart: "FULL",
                name: "Casual leave",
            },
        ]);
    });
});

describe("attendance integration", () => {
    it("marks approved leave on the attendance calendar and the team roster, not pending leave", async () => {
        const { hr, manager, worker } = await team();
        const cl = await makeType(hr);
        const approved = await apply(worker.actor, cl.id, { endDate: "2026-12-15" });
        await decide(manager.actor, approved.id);
        await apply(worker.actor, cl.id, { startDate: "2026-12-16", endDate: "2026-12-16" });

        const month = await getAttendanceMonth({ actor: worker.actor, query: { month: "2026-12" }, now: NOW });
        const status = (date: string) => month.days.find((day) => day.date === date)!;
        expect(status("2026-12-14")).toMatchObject({ status: "ON_LEAVE", leaveName: "Casual leave" });
        expect(status("2026-12-15").status).toBe("ON_LEAVE");
        expect(status("2026-12-16").status).toBe("PENDING");
        expect(month.summary.onLeave).toBe(2);

        const roster = await getDailyRoster({
            actor: manager.actor,
            query: { date: "2026-12-14" },
            now: istInstant("2026-12-14", "12:00"),
        });
        expect(roster.items.find((item) => item.id === worker.employee.id)!.day.status).toBe("ON_LEAVE");
        expect(roster.counts.onLeave).toBe(1);
    });
});
