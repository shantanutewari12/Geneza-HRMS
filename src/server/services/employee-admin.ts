import "server-only";
import { eq } from "drizzle-orm";
import { departmentsTable } from "@/drizzle/schemas";
import { DEFAULT_ONBOARDING_TASKS, getEmployeeFullName, type EmployeeStatus } from "@/features/employees/constants";
import type { CreateEmployeeData, ListDirectoryInput, UpdateEmployeeData } from "@/features/employees/schemas";
import { buildOrgTree } from "@/features/employees/utils/org-tree";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination, type Paginated } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { canAccessEmployee, resolveEmployeeScope } from "@/server/access-control/employee-scope";
import { db, type Transaction } from "@/server/database/client";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { employeeScopeCondition } from "@/server/database/data-store/employee-scope-filter";
import {
    countDirectReports,
    findEmployeeByIdForUpdate,
    findEmployeeByWorkEmail,
    findEmployeesByIds,
    getEmployeeDetail,
    getManagerChain,
    insertEmployee,
    listDirectory,
    listEmployeeOptions,
    listOrgChartNodes,
    nextEmployeeCode,
    updateEmployeeRow,
    type DirectoryRow,
    type EmployeeRecord,
} from "@/server/database/data-store/employees";
import {
    countPendingOnboardingTasks,
    findOnboardingTaskForUpdate,
    insertOnboardingTasks,
    listOnboardingTasks,
    setOnboardingTaskState,
} from "@/server/database/data-store/onboarding";
import { findDepartmentById, findDesignationById } from "@/server/database/data-store/organization";
import { findUserByIdForUpdate, setUserActiveState } from "@/server/database/data-store/users";
import { diffChanges } from "@/server/services/audit-utils";
import { generateTemporaryPassword } from "@/server/services/password";
import { createUserAccount } from "@/server/services/user-admin";

/** Personal details: HR-controlled, visible to HR and the employee only, and never copied into audit values. */
const PERSONAL_FIELDS = [
    "phone",
    "personalEmail",
    "dateOfBirth",
    "gender",
    "addressLine",
    "city",
    "state",
    "postalCode",
    "emergencyContactName",
    "emergencyContactPhone",
    "emergencyContactRelation",
] as const;

/** Fields HR can change through the update form, other than status/exit date (audited separately). */
const WORK_FIELDS = [
    "firstName",
    "lastName",
    "dateOfJoining",
    "employmentType",
    "departmentId",
    "designationId",
    "managerId",
    "teamLeadId",
    "buddyId",
    "workLocation",
] as const;

type References = {
    departmentId: string | null;
    designationId: string | null;
    managerId: string | null;
    teamLeadId: string | null;
    buddyId: string | null;
};

/**
 * Every referenced department, designation and colleague must exist and still be current. References that did not
 * change are skipped, so HR can still edit a record whose manager has since left.
 */
async function assertAssignable(next: References, current: References | null, tx: Transaction, employeeId?: string) {
    const changed = <K extends keyof References>(key: K) => next[key] !== null && next[key] !== current?.[key];

    if (changed("departmentId")) {
        const department = await findDepartmentById(next.departmentId!, tx);
        if (!department?.isActive) throw new NotFoundError("Department not found.");
    }
    if (changed("designationId")) {
        const designation = await findDesignationById(next.designationId!, tx);
        if (!designation?.isActive) throw new NotFoundError("Designation not found.");
    }

    const colleagues: [keyof References, string][] = [
        ["managerId", "Reporting manager"],
        ["teamLeadId", "Team lead"],
        ["buddyId", "Buddy"],
    ];
    for (const [key, label] of colleagues) {
        const id = next[key];
        if (id === null) continue;
        if (employeeId && id === employeeId)
            throw new ConflictError(`An employee cannot be their own ${label.toLowerCase()}.`);
        if (!changed(key)) continue;
        const [found] = await findEmployeesByIds([id], tx);
        if (!found || found.status === "EXITED") throw new NotFoundError(`${label} not found.`);
    }

    if (employeeId && changed("managerId")) {
        const ancestors = await getManagerChain(next.managerId!, tx);
        if (ancestors.includes(employeeId)) {
            throw new ConflictError(
                "That reporting line would create a loop: the manager already reports to this person.",
            );
        }
    }
}

type CreateEmployeeInput = { actorUserId: string | null; input: CreateEmployeeData };

/** Creates the employee, optionally their sign-in account, the joining checklist and the audit record, atomically. */
export async function createEmployee({ actorUserId, input }: CreateEmployeeInput) {
    const temporaryPassword = input.createLogin ? generateTemporaryPassword() : null;
    const fullName = getEmployeeFullName(input);

    return db.transaction(async (tx) => {
        if (await findEmployeeByWorkEmail(input.workEmail, tx)) {
            throw new ConflictError("An employee with this work email already exists.");
        }
        await assertAssignable(input, null, tx);

        const user = temporaryPassword
            ? await createUserAccount(
                  {
                      email: input.workEmail,
                      name: fullName,
                      password: temporaryPassword,
                      roles: [],
                      actorUserId,
                      mustChangePassword: true,
                  },
                  tx,
              )
            : null;

        const { createLogin: _createLogin, ...columns } = input;
        const employee = await insertEmployee(
            { ...columns, employeeCode: await nextEmployeeCode(tx), userId: user?.id ?? null, status: "ONBOARDING" },
            tx,
        );
        await insertOnboardingTasks(employee.id, DEFAULT_ONBOARDING_TASKS, tx);
        await writeAuditLog(
            {
                actorUserId,
                action: "EMPLOYEE_CREATED",
                entityType: "employee",
                entityId: employee.id,
                after: {
                    employeeCode: employee.employeeCode,
                    name: fullName,
                    workEmail: employee.workEmail,
                    departmentId: employee.departmentId,
                    designationId: employee.designationId,
                    managerId: employee.managerId,
                    teamLeadId: employee.teamLeadId,
                    hasLogin: user !== null,
                },
            },
            tx,
        );
        return { employee, temporaryPassword };
    });
}

const pick = <K extends string>(source: Record<string, unknown>, keys: readonly K[]) =>
    Object.fromEntries(keys.map((key) => [key, source[key] ?? null])) as Record<K, unknown>;

type UpdateEmployeeInput = { actorUserId: string | null; input: UpdateEmployeeData };

export async function updateEmployee({ actorUserId, input }: UpdateEmployeeInput) {
    return db.transaction(async (tx) => {
        const current = await findEmployeeByIdForUpdate(input.employeeId, tx);
        if (!current) throw new NotFoundError("Employee not found.");

        await assertAssignable(input, current, tx, current.id);

        const statusChanged = input.status !== current.status;
        const exiting = statusChanged && input.status === "EXITED";
        if (exiting) await prepareExit(current, actorUserId, tx);

        const exitDate = input.status === "EXITED" ? (input.exitDate ?? new Date().toISOString().slice(0, 10)) : null;
        const { employeeId: _employeeId, ...columns } = input;
        const updated = await updateEmployeeRow(current.id, { ...columns, exitDate }, tx);
        if (!updated) throw new NotFoundError("Employee not found.");

        const work = diffChanges(pick(current, WORK_FIELDS), pick(updated, WORK_FIELDS));
        const personalChanged = PERSONAL_FIELDS.filter(
            (field) => (current[field] ?? null) !== (updated[field] ?? null),
        );
        if (Object.keys(work.after).length > 0 || personalChanged.length > 0) {
            await writeAuditLog(
                {
                    actorUserId,
                    action: "EMPLOYEE_UPDATED",
                    entityType: "employee",
                    entityId: current.id,
                    before: work.before,
                    // Personal details are named, never copied: the audit trail must not become a second PII store.
                    after: {
                        ...work.after,
                        ...(personalChanged.length > 0 ? { personalFieldsChanged: personalChanged } : {}),
                    },
                },
                tx,
            );
        }
        if (statusChanged) {
            await writeAuditLog(
                {
                    actorUserId,
                    action: "EMPLOYEE_STATUS_CHANGED",
                    entityType: "employee",
                    entityId: current.id,
                    before: { status: current.status, exitDate: current.exitDate },
                    after: { status: updated.status, exitDate: updated.exitDate },
                },
                tx,
            );
        }
        return updated;
    });
}

/** Exit rules: nobody is left without a manager, the last super admin keeps access, and the login is revoked. */
async function prepareExit(employee: EmployeeRecord, actorUserId: string | null, tx: Transaction) {
    const reports = await countDirectReports(employee.id, tx);
    if (reports > 0) {
        throw new ConflictError(
            `Reassign ${reports} direct report${reports === 1 ? "" : "s"} to another manager before marking this employee as exited.`,
        );
    }

    if (employee.userId) {
        const user = await findUserByIdForUpdate(employee.userId, tx);
        if (user?.roles.includes("SUPER_ADMIN")) {
            throw new ConflictError(
                "Remove the Super admin role from this account before marking the employee as exited.",
            );
        }
        if (user?.isActive) {
            await setUserActiveState(user.id, false, tx);
            await writeAuditLog(
                {
                    actorUserId,
                    action: "USER_DEACTIVATED",
                    entityType: "user",
                    entityId: user.id,
                    before: { isActive: true },
                    after: { isActive: false },
                    context: { reason: "Employee exited" },
                },
                tx,
            );
        }
    }

    await tx
        .update(departmentsTable)
        .set({ headEmployeeId: null })
        .where(eq(departmentsTable.headEmployeeId, employee.id));
}

export type DirectoryItem = DirectoryRow & { canViewProfile: boolean };

export async function listDirectoryForActor({
    actor,
    filter,
}: {
    actor: Actor;
    filter: ListDirectoryInput;
}): Promise<Paginated<DirectoryItem>> {
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listDirectory({
        offset,
        limit: pageSize,
        search: filter.search || undefined,
        departmentId: filter.departmentId,
        status: filter.status,
        // Leavers disappear from the company directory; only HR keeps a view of them.
        excludeExited: !actor.permissions.has("employee:manage"),
        scopeCondition: filter.accessibleOnly
            ? employeeScopeCondition(resolveEmployeeScope(actor, "employee", "view"))
            : undefined,
    });

    return {
        items: items.map((row) => ({
            ...row,
            canViewProfile: canAccessEmployee(
                actor,
                {
                    employeeId: row.id,
                    departmentId: row.departmentId,
                    managerId: row.managerId,
                    teamLeadId: row.teamLeadId,
                },
                "employee",
                "view",
            ),
        })),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

const PERSONAL_KEYS = PERSONAL_FIELDS;

/** Everything a profile page needs, with personal details included only when the caller is entitled to them. */
export async function getEmployeeProfile({ actor, employeeId }: { actor: Actor; employeeId: string }) {
    const detail = await getEmployeeDetail(employeeId);
    if (!detail) throw new NotFoundError("Employee not found.");

    const allowed = canAccessEmployee(
        actor,
        {
            employeeId: detail.id,
            departmentId: detail.departmentId,
            managerId: detail.managerId,
            teamLeadId: detail.teamLeadId,
        },
        "employee",
        "view",
    );
    if (!allowed) throw new ForbiddenError("You do not have access to this employee.");

    const isSelf = actor.employeeId === detail.id;
    const canManage = actor.permissions.has("employee:manage");
    const canViewPersonal = isSelf || actor.permissions.has("employee:view:sensitive");
    const canSeeOnboarding = isSelf || actor.permissions.has("onboarding:manage");

    return {
        employee: {
            id: detail.id,
            employeeCode: detail.employeeCode,
            firstName: detail.firstName,
            lastName: detail.lastName,
            workEmail: detail.workEmail,
            workLocation: detail.workLocation,
            employmentType: detail.employmentType,
            status: detail.status as EmployeeStatus,
            dateOfJoining: detail.dateOfJoining,
            departmentId: detail.departmentId,
            departmentName: detail.departmentName,
            designationId: detail.designationId,
            designationName: detail.designationName,
            managerId: detail.managerId,
            managerName: detail.managerName,
            teamLeadId: detail.teamLeadId,
            teamLeadName: detail.teamLeadName,
            buddyId: detail.buddyId,
            buddyName: detail.buddyName,
            // Account details are HR-only.
            ...(canManage
                ? { exitDate: detail.exitDate, hasLogin: detail.hasLogin, loginActive: detail.loginActive }
                : {}),
        },
        personal: canViewPersonal
            ? (Object.fromEntries(PERSONAL_KEYS.map((key) => [key, detail[key]])) as Record<
                  (typeof PERSONAL_KEYS)[number],
                  string | null
              >)
            : null,
        onboarding: canSeeOnboarding ? await listOnboardingTasks(detail.id) : null,
        isSelf,
        canManage,
        canManageOnboarding: actor.permissions.has("onboarding:manage"),
    };
}

export type EmployeeProfile = Awaited<ReturnType<typeof getEmployeeProfile>>;

export async function completeOnboardingTask({
    actorUserId,
    taskId,
    completed,
}: {
    actorUserId: string | null;
    taskId: string;
    completed: boolean;
}) {
    await db.transaction(async (tx) => {
        const task = await findOnboardingTaskForUpdate(taskId, tx);
        if (!task) throw new NotFoundError("Onboarding task not found.");
        if ((task.status === "COMPLETED") === completed) return;

        await setOnboardingTaskState(task.id, { completed, completedByUserId: actorUserId }, tx);
        await writeAuditLog(
            {
                actorUserId,
                action: "ONBOARDING_TASK_UPDATED",
                entityType: "employee",
                entityId: task.employeeId,
                after: { task: task.title, completed },
            },
            tx,
        );

        if (!completed || (await countPendingOnboardingTasks(task.employeeId, tx)) > 0) return;
        const employee = await findEmployeeByIdForUpdate(task.employeeId, tx);
        if (employee?.status !== "ONBOARDING") return;

        await updateEmployeeRow(employee.id, { status: "ACTIVE" }, tx);
        await writeAuditLog(
            {
                actorUserId,
                action: "EMPLOYEE_STATUS_CHANGED",
                entityType: "employee",
                entityId: employee.id,
                before: { status: "ONBOARDING" },
                after: { status: "ACTIVE" },
                context: { reason: "Onboarding checklist completed" },
            },
            tx,
        );
    });
}

/** The company org chart: names, titles and departments only, so every signed-in employee may see it. */
export async function getOrgChart() {
    return buildOrgTree(await listOrgChartNodes());
}

export { listEmployeeOptions };
