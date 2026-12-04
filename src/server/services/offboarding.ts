import "server-only";
import { DEFAULT_OFFBOARDING_TASKS } from "@/features/offboarding/constants";
import type {
    completeOffboardingSchema,
    initiateOffboardingSchema,
    listOffboardingCasesSchema,
    toggleOffboardingTaskSchema,
} from "@/features/offboarding/schemas";
import { updateEmployeeSchema } from "@/features/employees/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { countOpenAssignmentsForEmployee } from "@/server/database/data-store/assets";
import { findEmployeeById } from "@/server/database/data-store/employees";
import {
    countOpenOffboardingCases,
    findOffboardingCaseById,
    findOffboardingCaseForEmployee,
    findOffboardingTaskById,
    findOpenOffboardingCaseForEmployee,
    insertOffboardingCase,
    insertOffboardingTasks,
    listOffboardingCases,
    listOffboardingTasks,
    updateOffboardingCaseRow,
    updateOffboardingTaskRow,
} from "@/server/database/data-store/offboarding";
import { db } from "@/server/database/client";
import { updateEmployee } from "@/server/services/employee-admin";
import type { z } from "zod";

type ListInput = z.output<typeof listOffboardingCasesSchema>;
type InitiateData = z.output<typeof initiateOffboardingSchema>;
type ToggleData = z.output<typeof toggleOffboardingTaskSchema>;
type CompleteData = z.output<typeof completeOffboardingSchema>;

function canManage(actor: Actor) {
    return actor.permissions.has("employee:manage") || actor.permissions.has("onboarding:manage");
}

function toCaseView(
    row: {
        id: string;
        employeeId: string;
        employeeName?: string;
        employeeCode?: string;
        employeeStatus?: string;
        lastWorkingDate: string;
        reason: string | null;
        status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
        initiatedByUserId: string;
        completedAt: Date | null;
        createdAt: Date;
        updatedAt: Date;
        doneTasks?: number;
        totalTasks?: number;
    },
    extras?: { openAssetAssignments?: number },
) {
    return {
        id: row.id,
        employeeId: row.employeeId,
        employeeName: row.employeeName ?? null,
        employeeCode: row.employeeCode ?? null,
        employeeStatus: row.employeeStatus ?? null,
        lastWorkingDate: row.lastWorkingDate,
        reason: row.reason,
        status: row.status,
        initiatedByUserId: row.initiatedByUserId,
        completedAt: row.completedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        doneTasks: row.doneTasks ?? 0,
        totalTasks: row.totalTasks ?? 0,
        openAssetAssignments: extras?.openAssetAssignments ?? 0,
    };
}

export async function listOffboardingCasesForActor({ actor, filter }: { actor: Actor; filter: ListInput }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage offboarding.");
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listOffboardingCases({
        status: filter.status,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map((item) => toCaseView(item)),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function getMyOffboarding({ actor }: { actor: Actor }) {
    if (!actor.employeeId) return { case: null, tasks: [] as const };
    const caseRow = await findOffboardingCaseForEmployee(actor.employeeId);
    if (!caseRow) return { case: null, tasks: [] as const };
    const employee = await findEmployeeById(caseRow.employeeId);
    const tasks = await listOffboardingTasks(caseRow.id);
    const openAssets = await countOpenAssignmentsForEmployee(caseRow.employeeId);
    return {
        case: toCaseView(
            {
                ...caseRow,
                employeeName: employee?.firstName,
                employeeCode: employee?.employeeCode,
                employeeStatus: employee?.status,
                doneTasks: tasks.filter((task) => task.isDone).length,
                totalTasks: tasks.length,
            },
            { openAssetAssignments: openAssets },
        ),
        tasks: tasks.map((task) => ({
            id: task.id,
            title: task.title,
            sortOrder: task.sortOrder,
            isDone: task.isDone,
            doneAt: task.doneAt?.toISOString() ?? null,
        })),
    };
}

export async function getOffboardingCase({ actor, caseId }: { actor: Actor; caseId: string }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage offboarding.");
    const caseRow = await findOffboardingCaseById(caseId);
    if (!caseRow) throw new NotFoundError("Offboarding case not found.");
    const employee = await findEmployeeById(caseRow.employeeId);
    const tasks = await listOffboardingTasks(caseRow.id);
    const openAssets = await countOpenAssignmentsForEmployee(caseRow.employeeId);
    return {
        case: toCaseView(
            {
                ...caseRow,
                employeeName: employee?.firstName,
                employeeCode: employee?.employeeCode,
                employeeStatus: employee?.status,
                doneTasks: tasks.filter((task) => task.isDone).length,
                totalTasks: tasks.length,
            },
            { openAssetAssignments: openAssets },
        ),
        tasks: tasks.map((task) => ({
            id: task.id,
            title: task.title,
            sortOrder: task.sortOrder,
            isDone: task.isDone,
            doneAt: task.doneAt?.toISOString() ?? null,
            doneByUserId: task.doneByUserId,
        })),
    };
}

export async function initiateOffboarding({ actor, input }: { actor: Actor; input: InitiateData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot initiate offboarding.");

    const employee = await findEmployeeById(input.employeeId);
    if (!employee) throw new NotFoundError("Employee not found.");
    if (employee.status !== "ACTIVE" && employee.status !== "ON_NOTICE") {
        throw new ConflictError("Offboarding can only start for active or on-notice employees.");
    }

    const existing = await findOpenOffboardingCaseForEmployee(employee.id);
    if (existing) throw new ConflictError("This employee already has an open offboarding case.");

    const openAssets = await countOpenAssignmentsForEmployee(employee.id);

    const created = await db.transaction(async (tx) => {
        const caseRow = await insertOffboardingCase(
            {
                employeeId: employee.id,
                lastWorkingDate: input.lastWorkingDate,
                reason: input.reason,
                status: "IN_PROGRESS",
                initiatedByUserId: actor.userId,
            },
            tx,
        );
        const tasks = await insertOffboardingTasks(caseRow.id, DEFAULT_OFFBOARDING_TASKS, tx);
        return { caseRow, tasks };
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "OFFBOARDING_INITIATED",
        entityType: "offboarding_case",
        entityId: created.caseRow.id,
        after: {
            employeeId: employee.id,
            lastWorkingDate: input.lastWorkingDate,
            openAssetAssignments: openAssets,
        },
    });

    return {
        case: toCaseView(
            {
                ...created.caseRow,
                employeeName: employee.firstName,
                employeeCode: employee.employeeCode,
                employeeStatus: employee.status,
                doneTasks: 0,
                totalTasks: created.tasks.length,
            },
            { openAssetAssignments: openAssets },
        ),
        tasks: created.tasks.map((task) => ({
            id: task.id,
            title: task.title,
            sortOrder: task.sortOrder,
            isDone: task.isDone,
            doneAt: null as string | null,
        })),
        openAssetAssignments: openAssets,
    };
}

export async function toggleOffboardingTask({ actor, input }: { actor: Actor; input: ToggleData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot update offboarding tasks.");
    const task = await findOffboardingTaskById(input.taskId);
    if (!task) throw new NotFoundError("Offboarding task not found.");

    const caseRow = await findOffboardingCaseById(task.caseId);
    if (!caseRow) throw new NotFoundError("Offboarding case not found.");
    if (caseRow.status !== "IN_PROGRESS") throw new ConflictError("This offboarding case is no longer open.");

    const updated = await updateOffboardingTaskRow(task.id, {
        isDone: input.isDone,
        doneAt: input.isDone ? new Date() : null,
        doneByUserId: input.isDone ? actor.userId : null,
    });
    if (!updated) throw new NotFoundError("Offboarding task not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "OFFBOARDING_TASK_UPDATED",
        entityType: "offboarding_task",
        entityId: task.id,
        after: { isDone: updated.isDone, caseId: caseRow.id },
    });

    return {
        id: updated.id,
        title: updated.title,
        sortOrder: updated.sortOrder,
        isDone: updated.isDone,
        doneAt: updated.doneAt?.toISOString() ?? null,
        doneByUserId: updated.doneByUserId,
    };
}

export async function completeOffboarding({ actor, input }: { actor: Actor; input: CompleteData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot complete offboarding.");
    const caseRow = await findOffboardingCaseById(input.caseId);
    if (!caseRow) throw new NotFoundError("Offboarding case not found.");
    if (caseRow.status !== "IN_PROGRESS") throw new ConflictError("This offboarding case is no longer open.");

    const tasks = await listOffboardingTasks(caseRow.id);
    const allDone = tasks.every((task) => task.isDone);
    if (!allDone && !input.force) {
        throw new ConflictError("Complete all checklist items, or force-complete as HR.");
    }

    // Mark remaining tasks done when force-completing.
    if (!allDone && input.force) {
        for (const task of tasks.filter((item) => !item.isDone)) {
            await updateOffboardingTaskRow(task.id, {
                isDone: true,
                doneAt: new Date(),
                doneByUserId: actor.userId,
            });
        }
    }

    await updateOffboardingCaseRow(caseRow.id, {
        status: "COMPLETED",
        completedAt: new Date(),
    });

    const employee = await findEmployeeById(caseRow.employeeId);
    if (!employee) throw new NotFoundError("Employee not found.");

    if (employee.status !== "EXITED") {
        const parsed = updateEmployeeSchema.parse({
            ...employee,
            employeeId: employee.id,
            status: "EXITED",
            exitDate: caseRow.lastWorkingDate,
        });
        await updateEmployee({ actorUserId: actor.userId, input: parsed });
    }

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "OFFBOARDING_COMPLETED",
        entityType: "offboarding_case",
        entityId: caseRow.id,
        after: { employeeId: caseRow.employeeId, exitDate: caseRow.lastWorkingDate, force: Boolean(input.force) },
    });

    return getOffboardingCase({ actor, caseId: caseRow.id });
}

export async function cancelOffboarding({ actor, caseId }: { actor: Actor; caseId: string }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot cancel offboarding.");
    const caseRow = await findOffboardingCaseById(caseId);
    if (!caseRow) throw new NotFoundError("Offboarding case not found.");
    if (caseRow.status !== "IN_PROGRESS") {
        throw new ConflictError("Only in-progress offboarding cases can be cancelled.");
    }

    const employee = await findEmployeeById(caseRow.employeeId);
    if (employee?.status === "EXITED") {
        throw new ConflictError("Cannot cancel after the employee has already exited.");
    }

    const updated = await updateOffboardingCaseRow(caseRow.id, { status: "CANCELLED" });
    if (!updated) throw new NotFoundError("Offboarding case not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "OFFBOARDING_CANCELLED",
        entityType: "offboarding_case",
        entityId: caseRow.id,
        after: { status: "CANCELLED" },
    });

    return getOffboardingCase({ actor, caseId });
}

export async function getOffboardingDashboardCounts({ actor }: { actor: Actor }) {
    const openCases = canManage(actor) ? await countOpenOffboardingCases() : 0;
    return { openCases };
}
