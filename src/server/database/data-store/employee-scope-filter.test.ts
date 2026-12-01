import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { employeesTable } from "@/drizzle/schemas";
import type { UserRole } from "@/features/auth/constants";
import { canAccessEmployee, resolveEmployeeScope } from "@/server/access-control/employee-scope";
import { db } from "@/server/database/client";
import { employeeScopeCondition } from "@/server/database/data-store/employee-scope-filter";
import { updateDepartmentRow } from "@/server/database/data-store/organization";

let fx: OrgFixture;

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
});

/** SQL filter and in-memory check must agree for every role, or lists and detail pages would diverge. */
describe("employeeScopeCondition", () => {
    it("matches exactly the employees canAccessEmployee allows, for every role", async () => {
        const { employee: cto } = await addEmployee(fx, { departmentId: fx.humanResources.id });
        const { employee: manager } = await addEmployee(fx, { managerId: cto.id });
        const { employee: lead } = await addEmployee(fx, { managerId: manager.id });
        const { employee: dev } = await addEmployee(fx, { managerId: manager.id, teamLeadId: lead.id });
        await addEmployee(fx, { departmentId: fx.humanResources.id });
        await updateDepartmentRow(fx.engineering.id, { headEmployeeId: manager.id });

        const everyone = await db.select().from(employeesTable);
        const people = [cto, manager, lead, dev];
        const roles: UserRole[][] = [["EMPLOYEE"], ["TEAM_LEAD"], ["MANAGER"], ["CTO"], ["HR"], ["PAYROLL_ADMIN"]];

        for (const viewer of people) {
            for (const heldRoles of roles) {
                const headed = viewer.id === manager.id ? [fx.engineering.id] : [];
                const actor = actorFor(viewer, heldRoles, headed);
                const fromSql = (
                    await db
                        .select({ id: employeesTable.id })
                        .from(employeesTable)
                        .where(employeeScopeCondition(resolveEmployeeScope(actor, "employee", "view")))
                )
                    .map((row) => row.id)
                    .sort();
                const fromCode = everyone
                    .filter((target) =>
                        canAccessEmployee(
                            actor,
                            {
                                employeeId: target.id,
                                departmentId: target.departmentId,
                                managerId: target.managerId,
                                teamLeadId: target.teamLeadId,
                            },
                            "employee",
                            "view",
                        ),
                    )
                    .map((row) => row.id)
                    .sort();
                expect(fromSql, `${heldRoles.join()} viewing as ${viewer.firstName}`).toEqual(fromCode);
            }
        }
    });

    it("matches nobody for an empty scope", async () => {
        await addEmployee(fx);
        const rows = await db
            .select()
            .from(employeesTable)
            .where(
                employeeScopeCondition({
                    all: false,
                    selfEmployeeId: null,
                    managedBy: null,
                    ledBy: null,
                    departmentIds: [],
                }),
            );
        expect(rows).toHaveLength(0);
    });
});
