import "server-only";
import type {
    createDepartmentSchema,
    createDesignationSchema,
    updateDepartmentSchema,
    updateDesignationSchema,
} from "@/features/organization/schemas";
import type { z } from "zod";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { db, type Transaction } from "@/server/database/client";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { findEmployeeById } from "@/server/database/data-store/employees";
import {
    countActiveEmployeesInDepartment,
    findDepartmentById,
    findDepartmentClash,
    findDesignationById,
    findDesignationByName,
    insertDepartment,
    insertDesignation,
    updateDepartmentRow,
    updateDesignationRow,
} from "@/server/database/data-store/organization";
import { employeesTable } from "@/drizzle/schemas";
import { and, count, eq, ne } from "drizzle-orm";
import { diffChanges } from "@/server/services/audit-utils";

type Actorless = { actorUserId: string | null };

async function assertValidHead(headEmployeeId: string | null, tx: Transaction) {
    if (headEmployeeId === null) return;
    const head = await findEmployeeById(headEmployeeId, tx);
    if (!head || head.status === "EXITED") throw new NotFoundError("Department head not found.");
}

export async function createDepartment({
    actorUserId,
    input,
}: Actorless & { input: z.output<typeof createDepartmentSchema> }) {
    return db.transaction(async (tx) => {
        if (await findDepartmentClash(input.name, input.code, null, tx)) {
            throw new ConflictError("A department with this name or code already exists.");
        }
        await assertValidHead(input.headEmployeeId, tx);

        const department = await insertDepartment(input, tx);
        await writeAuditLog(
            {
                actorUserId,
                action: "DEPARTMENT_CREATED",
                entityType: "department",
                entityId: department.id,
                after: { name: department.name, code: department.code, headEmployeeId: department.headEmployeeId },
            },
            tx,
        );
        return department;
    });
}

export async function updateDepartment({
    actorUserId,
    input,
}: Actorless & { input: z.output<typeof updateDepartmentSchema> }) {
    const { departmentId, ...values } = input;
    return db.transaction(async (tx) => {
        const current = await findDepartmentById(departmentId, tx);
        if (!current) throw new NotFoundError("Department not found.");
        if (await findDepartmentClash(values.name, values.code, departmentId, tx)) {
            throw new ConflictError("A department with this name or code already exists.");
        }
        await assertValidHead(values.headEmployeeId, tx);
        if (current.isActive && !values.isActive) {
            const headcount = await countActiveEmployeesInDepartment(departmentId, tx);
            if (headcount > 0) {
                throw new ConflictError(
                    `Move the ${headcount} employee${headcount === 1 ? "" : "s"} in this department first.`,
                );
            }
        }

        const updated = await updateDepartmentRow(departmentId, values, tx);
        if (!updated) throw new NotFoundError("Department not found.");

        const keys = ["name", "code", "description", "headEmployeeId", "isActive"] as const;
        const { before, after } = diffChanges(
            Object.fromEntries(keys.map((key) => [key, current[key]])),
            Object.fromEntries(keys.map((key) => [key, updated[key]])),
        );
        if (Object.keys(after).length > 0) {
            await writeAuditLog(
                {
                    actorUserId,
                    action: "DEPARTMENT_UPDATED",
                    entityType: "department",
                    entityId: departmentId,
                    before,
                    after,
                },
                tx,
            );
        }
        return updated;
    });
}

export async function createDesignation({
    actorUserId,
    input,
}: Actorless & { input: z.output<typeof createDesignationSchema> }) {
    return db.transaction(async (tx) => {
        if (await findDesignationByName(input.name, null, tx)) {
            throw new ConflictError("A designation with this name already exists.");
        }
        const designation = await insertDesignation(input, tx);
        await writeAuditLog(
            {
                actorUserId,
                action: "DESIGNATION_CREATED",
                entityType: "designation",
                entityId: designation.id,
                after: { name: designation.name },
            },
            tx,
        );
        return designation;
    });
}

export async function updateDesignation({
    actorUserId,
    input,
}: Actorless & { input: z.output<typeof updateDesignationSchema> }) {
    const { designationId, ...values } = input;
    return db.transaction(async (tx) => {
        const current = await findDesignationById(designationId, tx);
        if (!current) throw new NotFoundError("Designation not found.");
        if (await findDesignationByName(values.name, designationId, tx)) {
            throw new ConflictError("A designation with this name already exists.");
        }
        if (current.isActive && !values.isActive) {
            const [row] = await tx
                .select({ total: count() })
                .from(employeesTable)
                .where(and(eq(employeesTable.designationId, designationId), ne(employeesTable.status, "EXITED")));
            if ((row?.total ?? 0) > 0) throw new ConflictError("This designation is still assigned to employees.");
        }

        const updated = await updateDesignationRow(designationId, values, tx);
        if (!updated) throw new NotFoundError("Designation not found.");

        const { before, after } = diffChanges(
            { name: current.name, isActive: current.isActive },
            { name: updated.name, isActive: updated.isActive },
        );
        if (Object.keys(after).length > 0) {
            await writeAuditLog(
                {
                    actorUserId,
                    action: "DESIGNATION_UPDATED",
                    entityType: "designation",
                    entityId: designationId,
                    before,
                    after,
                },
                tx,
            );
        }
        return updated;
    });
}
