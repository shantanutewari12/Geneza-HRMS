import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { usersTable } from "@/drizzle/schemas";
import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { ForbiddenError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import {
    getAttendanceSummaryReport,
    getEmployeeDistributionReport,
    getLeaveSummaryReport,
} from "@/server/services/reports";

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

describe("reports scope", () => {
    it("lets a team lead see only led members, not another department", async () => {
        const lead = await person({ firstName: "Leo" }, ["EMPLOYEE", "TEAM_LEAD"]);
        const member = await person({
            firstName: "Wes",
            departmentId: fx.engineering.id,
            teamLeadId: lead.employee.id,
        });
        const otherDept = await person({
            firstName: "Otto",
            departmentId: fx.humanResources.id,
        });

        const report = await getAttendanceSummaryReport({
            actor: lead.actor,
            input: { month: "2026-12", page: 1, pageSize: 50 },
            now: new Date("2026-12-04T04:00:00.000Z"),
        });

        const ids = report.items.map((row) => row.id);
        expect(ids).toContain(member.employee.id);
        expect(ids).not.toContain(otherDept.employee.id);
    });

    it("blocks employees without report permissions", async () => {
        const worker = await person({ firstName: "Wes" });
        await expect(
            getAttendanceSummaryReport({
                actor: worker.actor,
                input: { month: "2026-12" },
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        await expect(
            getLeaveSummaryReport({ actor: worker.actor, input: { month: "2026-12" } }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("returns department distribution for HR", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        await person({ firstName: "Wes", departmentId: fx.engineering.id });
        const distribution = await getEmployeeDistributionReport({ actor: hr.actor, input: {} });
        expect(distribution.total).toBeGreaterThanOrEqual(2);
        expect(distribution.byDepartment.some((row) => row.departmentName === "Engineering")).toBe(true);
    });
});
