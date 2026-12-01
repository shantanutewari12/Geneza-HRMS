import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { actorFor, addEmployee, createOrgFixture, employeeInput, type OrgFixture } from "@tests/helpers/org-fixtures";
import { eq } from "drizzle-orm";
import { departmentsTable, employeesTable } from "@/drizzle/schemas";
import { createUserAccount } from "@/server/services/user-admin";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { findEmployeeById, findActorEmployeeContext } from "@/server/database/data-store/employees";
import { listOnboardingTasks } from "@/server/database/data-store/onboarding";
import { updateDepartmentRow } from "@/server/database/data-store/organization";
import { findUserById } from "@/server/database/data-store/users";
import {
    completeOnboardingTask,
    createEmployee,
    getEmployeeProfile,
    listDirectoryForActor,
    updateEmployee,
} from "@/server/services/employee-admin";
import { verifyPassword } from "@/server/services/password";
import { updateUserRoles } from "@/server/services/user-admin";
import { updateEmployeeSchema } from "@/features/employees/schemas";

let fx: OrgFixture;

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
});

/** Update input that keeps everything as-is except the given fields. */
async function editInput(employeeId: string, changes: Record<string, unknown> = {}) {
    const current = (await findEmployeeById(employeeId))!;
    return updateEmployeeSchema.parse({ ...current, employeeId, ...changes });
}

describe("createEmployee", () => {
    it("issues sequential GS-XXXX codes, starts in onboarding and creates the joining checklist", async () => {
        const { employee: first } = await addEmployee(fx);
        const { employee: second } = await addEmployee(fx);

        expect(first.employeeCode).toBe("GS-0001");
        expect(second.employeeCode).toBe("GS-0002");
        expect(first.status).toBe("ONBOARDING");
        const tasks = await listOnboardingTasks(first.id);
        expect(tasks.length).toBeGreaterThanOrEqual(5);
        expect(tasks.every((task) => task.status === "PENDING")).toBe(true);
    });

    it("writes an audit record attributed to the actor", async () => {
        const admin = await createUserAccount({
            email: "hr@geneza.test",
            name: "HR",
            password: "Correct-Horse-9",
            roles: ["HR"],
            actorUserId: null,
        });
        const { employee } = await addEmployee(fx, {}, admin.id);

        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "EMPLOYEE_CREATED" });
        expect(items).toHaveLength(1);
        expect(items[0]?.entityId).toBe(employee.id);
        expect(items[0]?.actorUserId).toBe(admin.id);
    });

    it("can create a sign-in account with a one-time temporary password that must be changed", async () => {
        const result = await addEmployee(fx, { workEmail: "Arjun@Geneza.test", createLogin: true });

        expect(result.temporaryPassword).toEqual(expect.any(String));
        const user = (await findUserById(result.employee.userId!))!;
        expect(user.email).toBe("arjun@geneza.test");
        expect(user.mustChangePassword).toBe(true);
        expect(user.roles).toEqual(["EMPLOYEE"]);
        expect(await verifyPassword(result.temporaryPassword!, user.passwordHash)).toBe(true);

        const { items } = await listAuditLogs({ offset: 0, limit: 20 });
        expect(JSON.stringify(items)).not.toContain(result.temporaryPassword!);
    });

    it("does not create an account unless asked to", async () => {
        const result = await addEmployee(fx, { createLogin: false });
        expect(result.temporaryPassword).toBeNull();
        expect(result.employee.userId).toBeNull();
    });

    it("rejects a work email that is already used by an employee or a user account", async () => {
        await addEmployee(fx, { workEmail: "taken@geneza.test" });
        await expect(addEmployee(fx, { workEmail: "TAKEN@geneza.test" })).rejects.toBeInstanceOf(ConflictError);

        await createUserAccount({
            email: "login@geneza.test",
            name: "Login",
            password: "Correct-Horse-9",
            roles: [],
            actorUserId: null,
        });
        await expect(addEmployee(fx, { workEmail: "login@geneza.test", createLogin: true })).rejects.toBeInstanceOf(
            ConflictError,
        );
    });

    it("leaves nothing behind when account creation fails part-way", async () => {
        await createUserAccount({
            email: "login@geneza.test",
            name: "Login",
            password: "Correct-Horse-9",
            roles: [],
            actorUserId: null,
        });
        await expect(addEmployee(fx, { workEmail: "login@geneza.test", createLogin: true })).rejects.toThrow();
        expect(await db.select().from(employeesTable)).toHaveLength(0);
    });

    it("rejects unknown or deactivated departments and designations", async () => {
        await updateDepartmentRow(fx.humanResources.id, { isActive: false });
        await expect(addEmployee(fx, { departmentId: fx.humanResources.id })).rejects.toBeInstanceOf(NotFoundError);
        await expect(addEmployee(fx, { designationId: "00000000-0000-4000-8000-000000000000" })).rejects.toBeInstanceOf(
            NotFoundError,
        );
    });

    it("rejects an exited or unknown reporting manager", async () => {
        const { employee: manager } = await addEmployee(fx);
        await db.update(employeesTable).set({ status: "EXITED" }).where(eq(employeesTable.id, manager.id));
        await expect(addEmployee(fx, { managerId: manager.id })).rejects.toBeInstanceOf(NotFoundError);
    });
});

describe("updateEmployee", () => {
    it("updates the record and audits only what changed, without writing personal values to the log", async () => {
        const { employee } = await addEmployee(fx);
        await updateEmployee({
            actorUserId: null,
            input: await editInput(employee.id, {
                workLocation: "Pune",
                phone: "+91 98765 43210",
                designationId: fx.lead.id,
            }),
        });

        const stored = (await findEmployeeById(employee.id))!;
        expect(stored.workLocation).toBe("Pune");
        expect(stored.phone).toBe("+91 98765 43210");

        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "EMPLOYEE_UPDATED" });
        const serialised = JSON.stringify(items[0]);
        expect(serialised).toContain("workLocation");
        expect(serialised).toContain("Pune");
        expect(serialised).not.toContain("98765");
        expect(items[0]?.after).toMatchObject({ personalFieldsChanged: ["phone"] });
    });

    it("does not write an audit entry when nothing changed", async () => {
        const { employee } = await addEmployee(fx);
        await updateEmployee({ actorUserId: null, input: await editInput(employee.id) });
        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "EMPLOYEE_UPDATED" });
        expect(items).toHaveLength(0);
    });

    it("rejects reporting to yourself and reporting cycles", async () => {
        const { employee: boss } = await addEmployee(fx);
        const { employee: mid } = await addEmployee(fx, { managerId: boss.id });
        const { employee: leaf } = await addEmployee(fx, { managerId: mid.id });

        await expect(
            updateEmployee({ actorUserId: null, input: await editInput(boss.id, { managerId: boss.id }) }),
        ).rejects.toBeInstanceOf(ConflictError);
        await expect(
            updateEmployee({ actorUserId: null, input: await editInput(boss.id, { managerId: leaf.id }) }),
        ).rejects.toBeInstanceOf(ConflictError);
        expect((await findEmployeeById(boss.id))?.managerId).toBeNull();
    });

    it("rejects an unknown employee", async () => {
        const { employee } = await addEmployee(fx);
        const input = await editInput(employee.id, { employeeId: "00000000-0000-4000-8000-000000000000" });
        await expect(updateEmployee({ actorUserId: null, input })).rejects.toBeInstanceOf(NotFoundError);
    });

    describe("when an employee exits", () => {
        async function withLogin() {
            return addEmployee(fx, { createLogin: true });
        }

        it("deactivates their sign-in and revokes sessions, and audits the status change", async () => {
            const { employee } = await withLogin();
            const before = (await findUserById(employee.userId!))!;

            await updateEmployee({
                actorUserId: null,
                input: await editInput(employee.id, { status: "EXITED", exitDate: "2026-03-31" }),
            });

            const user = (await findUserById(employee.userId!))!;
            expect(user.isActive).toBe(false);
            expect(user.tokenVersion).toBeGreaterThan(before.tokenVersion);
            const statusLog = await listAuditLogs({ offset: 0, limit: 10, action: "EMPLOYEE_STATUS_CHANGED" });
            expect(statusLog.items).toHaveLength(1);
        });

        it("is blocked while the person still has direct reports", async () => {
            const { employee: manager } = await withLogin();
            await addEmployee(fx, { managerId: manager.id });
            await expect(
                updateEmployee({
                    actorUserId: null,
                    input: await editInput(manager.id, { status: "EXITED", exitDate: "2026-03-31" }),
                }),
            ).rejects.toBeInstanceOf(ConflictError);
            expect((await findEmployeeById(manager.id))?.status).toBe("ONBOARDING");
        });

        it("is blocked for an account that holds the super admin role", async () => {
            const { employee } = await withLogin();
            await updateUserRoles({ actorUserId: employee.userId!, userId: employee.userId!, roles: ["SUPER_ADMIN"] });
            await expect(
                updateEmployee({
                    actorUserId: null,
                    input: await editInput(employee.id, { status: "EXITED", exitDate: "2026-03-31" }),
                }),
            ).rejects.toBeInstanceOf(ConflictError);
            expect((await findUserById(employee.userId!))?.isActive).toBe(true);
        });

        it("stops them heading a department", async () => {
            const { employee } = await addEmployee(fx);
            await updateDepartmentRow(fx.engineering.id, { headEmployeeId: employee.id });
            await updateEmployee({
                actorUserId: null,
                input: await editInput(employee.id, { status: "EXITED", exitDate: "2026-03-31" }),
            });
            const [dept] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, fx.engineering.id));
            expect(dept?.headEmployeeId).toBeNull();
        });
    });
});

describe("findActorEmployeeContext", () => {
    it("links a user to their employee record and the departments they head", async () => {
        const { employee } = await addEmployee(fx, { createLogin: true });
        await updateDepartmentRow(fx.engineering.id, { headEmployeeId: employee.id });
        await updateDepartmentRow(fx.humanResources.id, { headEmployeeId: employee.id, isActive: false });

        const context = await findActorEmployeeContext(employee.userId!);
        expect(context.employeeId).toBe(employee.id);
        expect(context.headedDepartmentIds).toEqual([fx.engineering.id]);
    });

    it("returns no employee for an account without a record", async () => {
        expect(await findActorEmployeeContext("00000000-0000-4000-8000-000000000000")).toEqual({
            employeeId: null,
            headedDepartmentIds: [],
        });
    });
});

describe("getEmployeeProfile (no access by guessing ids)", () => {
    it("lets an employee open their own profile, including personal details", async () => {
        const { employee } = await addEmployee(fx, { phone: "+91 90000 00001", dateOfBirth: "1995-04-02" });
        const profile = await getEmployeeProfile({ actor: actorFor(employee), employeeId: employee.id });
        expect(profile.personal?.dateOfBirth).toBe("1995-04-02");
    });

    it("refuses another employee's profile", async () => {
        const { employee: me } = await addEmployee(fx);
        const { employee: other } = await addEmployee(fx);
        await expect(getEmployeeProfile({ actor: actorFor(me), employeeId: other.id })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });

    it("lets a manager open a direct report but hides personal details", async () => {
        const { employee: manager } = await addEmployee(fx);
        const { employee: report } = await addEmployee(fx, { managerId: manager.id, phone: "+91 90000 00002" });
        const { employee: stranger } = await addEmployee(fx);

        const profile = await getEmployeeProfile({ actor: actorFor(manager, ["MANAGER"]), employeeId: report.id });
        expect(profile.employee.firstName).toBe("Test");
        expect(profile.personal).toBeNull();
        expect(JSON.stringify(profile)).not.toContain("90000 00002");
        await expect(
            getEmployeeProfile({ actor: actorFor(manager, ["MANAGER"]), employeeId: stranger.id }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("lets a department head open anyone in a headed department", async () => {
        const { employee: head } = await addEmployee(fx);
        const { employee: member } = await addEmployee(fx);
        const actor = actorFor(head, ["MANAGER"], [fx.engineering.id]);
        expect((await getEmployeeProfile({ actor, employeeId: member.id })).employee.id).toBe(member.id);
    });

    it("lets HR open anyone including personal details", async () => {
        const { employee: hr } = await addEmployee(fx);
        const { employee: other } = await addEmployee(fx, { phone: "+91 90000 00003" });
        const profile = await getEmployeeProfile({ actor: actorFor(hr, ["HR"]), employeeId: other.id });
        expect(profile.personal?.phone).toBe("+91 90000 00003");
    });

    it("reports a missing employee as not found", async () => {
        const { employee: hr } = await addEmployee(fx);
        await expect(
            getEmployeeProfile({ actor: actorFor(hr, ["HR"]), employeeId: "00000000-0000-4000-8000-000000000000" }),
        ).rejects.toBeInstanceOf(NotFoundError);
    });
});

describe("listDirectoryForActor", () => {
    it("shows every colleague to everyone but flags which profiles can be opened", async () => {
        const { employee: manager } = await addEmployee(fx);
        const { employee: report } = await addEmployee(fx, { managerId: manager.id });
        const { employee: stranger } = await addEmployee(fx);

        const result = await listDirectoryForActor({ actor: actorFor(manager, ["MANAGER"]), filter: {} });
        const byId = new Map(result.items.map((item) => [item.id, item]));
        expect(result.total).toBe(3);
        expect(byId.get(manager.id)?.canViewProfile).toBe(true);
        expect(byId.get(report.id)?.canViewProfile).toBe(true);
        expect(byId.get(stranger.id)?.canViewProfile).toBe(false);
    });

    it("never exposes personal fields in directory rows", async () => {
        const { employee } = await addEmployee(fx, { phone: "+91 90000 00004", personalEmail: "me@home.test" });
        const result = await listDirectoryForActor({ actor: actorFor(employee), filter: {} });
        const serialised = JSON.stringify(result);
        expect(serialised).not.toContain("90000 00004");
        expect(serialised).not.toContain("me@home.test");
    });

    it("hides exited employees from everyone but HR", async () => {
        const { employee: me } = await addEmployee(fx);
        const { employee: gone } = await addEmployee(fx);
        await db.update(employeesTable).set({ status: "EXITED" }).where(eq(employeesTable.id, gone.id));

        expect((await listDirectoryForActor({ actor: actorFor(me), filter: {} })).total).toBe(1);
        expect((await listDirectoryForActor({ actor: actorFor(me, ["HR"]), filter: {} })).total).toBe(2);
    });

    it("can be limited to the people the caller may open, and searched", async () => {
        const { employee: manager } = await addEmployee(fx, { firstName: "Paul" });
        await addEmployee(fx, { firstName: "Shantanu", managerId: manager.id });
        await addEmployee(fx, { firstName: "Joshua" });

        const actor = actorFor(manager, ["MANAGER"]);
        const mine = await listDirectoryForActor({ actor, filter: { accessibleOnly: true } });
        expect(mine.items.map((item) => item.firstName).sort()).toEqual(["Paul", "Shantanu"]);

        const found = await listDirectoryForActor({ actor, filter: { search: "josh" } });
        expect(found.items.map((item) => item.firstName)).toEqual(["Joshua"]);
        const literal = await listDirectoryForActor({ actor, filter: { search: "%" } });
        expect(literal.total).toBe(0);
    });

    it("filters by department", async () => {
        const { employee: me } = await addEmployee(fx);
        await addEmployee(fx, { departmentId: fx.humanResources.id });
        const result = await listDirectoryForActor({
            actor: actorFor(me),
            filter: { departmentId: fx.humanResources.id },
        });
        expect(result.total).toBe(1);
    });
});

describe("onboarding checklist", () => {
    it("activates the employee once every task is complete and audits it", async () => {
        const { employee } = await addEmployee(fx);
        const tasks = await listOnboardingTasks(employee.id);

        for (const task of tasks) await completeOnboardingTask({ actorUserId: null, taskId: task.id, completed: true });

        expect((await findEmployeeById(employee.id))?.status).toBe("ACTIVE");
        const log = await listAuditLogs({ offset: 0, limit: 50, action: "EMPLOYEE_STATUS_CHANGED" });
        expect(log.items).toHaveLength(1);
    });

    it("stays in onboarding while tasks remain, and a task can be reopened", async () => {
        const { employee } = await addEmployee(fx);
        const [first] = await listOnboardingTasks(employee.id);
        await completeOnboardingTask({ actorUserId: null, taskId: first!.id, completed: true });
        expect((await findEmployeeById(employee.id))?.status).toBe("ONBOARDING");

        await completeOnboardingTask({ actorUserId: null, taskId: first!.id, completed: false });
        expect((await listOnboardingTasks(employee.id))[0]?.status).toBe("PENDING");
    });

    it("rejects an unknown task", async () => {
        await expect(
            completeOnboardingTask({
                actorUserId: null,
                taskId: "00000000-0000-4000-8000-000000000000",
                completed: true,
            }),
        ).rejects.toBeInstanceOf(NotFoundError);
    });
});

describe("createEmployee input", () => {
    it("normalises blank optional fields to null", () => {
        const input = employeeInput(fx, { lastName: "  ", phone: "", workLocation: "" });
        expect(input.lastName).toBeNull();
        expect(input.phone).toBeNull();
        expect(input.workLocation).toBeNull();
    });

    it("is exposed as a service function", () => {
        expect(createEmployee).toBeTypeOf("function");
    });
});
