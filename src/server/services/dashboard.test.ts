import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { usersTable } from "@/drizzle/schemas";
import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { db } from "@/server/database/client";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import { getApprovalQueueSummary, getDashboardOverview } from "@/server/services/dashboard";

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

describe("getDashboardOverview", () => {
    it("returns employee widgets for a plain employee", async () => {
        const worker = await person({ firstName: "Wes" });
        const overview = await getDashboardOverview({
            actor: worker.actor,
            now: new Date("2026-12-04T04:00:00.000Z"),
        });
        expect(overview.employee.enabled).toBe(true);
        expect(overview.team.enabled).toBe(false);
        expect(overview.hr.enabled).toBe(false);
        expect(overview.payroll.enabled).toBe(false);
        expect(overview.system.enabled).toBe(false);
        expect(overview.employee.month).toBe("2026-12");
    });

    it("includes team queue counts for a manager with a report", async () => {
        const manager = await person({ firstName: "Maya" }, ["EMPLOYEE", "MANAGER"]);
        const worker = await person({ firstName: "Wes", managerId: manager.employee.id });
        void worker;
        const overview = await getDashboardOverview({
            actor: actorFor(manager.employee, ["EMPLOYEE", "MANAGER"]),
            now: new Date("2026-12-04T04:00:00.000Z"),
        });
        expect(overview.team.enabled).toBe(true);
        expect(overview.team.memberCount).toBeGreaterThanOrEqual(1);
        expect(overview.queues).toMatchObject({
            leaveApprovals: expect.any(Number),
            timesheetApprovals: expect.any(Number),
        });
    });

    it("exposes HR KPIs without payroll for HR", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        await person({ firstName: "Wes" });
        const overview = await getDashboardOverview({
            actor: hr.actor,
            now: new Date("2026-12-04T04:00:00.000Z"),
        });
        expect(overview.hr.enabled).toBe(true);
        expect(overview.hr.totalEmployees).toBeGreaterThanOrEqual(2);
        expect(overview.payroll.enabled).toBe(false);
    });

    it("exposes system health for SUPER_ADMIN without payroll widgets", async () => {
        const admin = await person({ firstName: "Sam" }, ["EMPLOYEE", "SUPER_ADMIN"]);
        const overview = await getDashboardOverview({
            actor: admin.actor,
            now: new Date("2026-12-04T04:00:00.000Z"),
        });
        expect(overview.system.enabled).toBe(true);
        expect(overview.payroll.enabled).toBe(false);
        expect(overview.system.shortcuts.map((item) => item.href)).toEqual(
            expect.arrayContaining(["/admin/users", "/admin/organization", "/admin/audit-logs"]),
        );
    });
});

describe("getApprovalQueueSummary", () => {
    it("reports which queues the actor can see", async () => {
        const manager = await person({ firstName: "Maya" }, ["EMPLOYEE", "MANAGER"]);
        const summary = await getApprovalQueueSummary({ actor: manager.actor });
        expect(summary.canApproveLeave).toBe(true);
        expect(summary.canApproveTimesheet).toBe(true);
        expect(summary.canManageEmployees).toBe(false);
        expect(summary.canCorrectAttendance).toBe(false);
    });
});
