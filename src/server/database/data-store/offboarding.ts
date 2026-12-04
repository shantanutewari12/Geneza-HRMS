import "server-only";
import { and, asc, count, desc, eq } from "drizzle-orm";
import { employeesTable, offboardingCasesTable, offboardingTasksTable } from "@/drizzle/schemas";
import type { OffboardingCaseStatus } from "@/features/offboarding/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type OffboardingCaseRecord = typeof offboardingCasesTable.$inferSelect;
export type NewOffboardingCase = typeof offboardingCasesTable.$inferInsert;
export type OffboardingTaskRecord = typeof offboardingTasksTable.$inferSelect;

export type OffboardingCaseListRow = {
    id: string;
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    employeeStatus: string;
    lastWorkingDate: string;
    reason: string | null;
    status: OffboardingCaseStatus;
    initiatedByUserId: string;
    completedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    doneTasks: number;
    totalTasks: number;
};

export async function insertOffboardingCase(values: NewOffboardingCase, executor: Executor = db) {
    const [row] = await executor.insert(offboardingCasesTable).values(values).returning();
    if (!row) throw new Error("Failed to create the offboarding case.");
    return row;
}

export async function insertOffboardingTasks(caseId: string, titles: readonly string[], executor: Executor = db) {
    if (titles.length === 0) return [];
    return executor
        .insert(offboardingTasksTable)
        .values(titles.map((title, index) => ({ caseId, title, sortOrder: index })))
        .returning();
}

export async function findOffboardingCaseById(caseId: string, executor: Executor = db) {
    const [row] = await executor.select().from(offboardingCasesTable).where(eq(offboardingCasesTable.id, caseId));
    return row ?? null;
}

export async function findOpenOffboardingCaseForEmployee(employeeId: string, executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(offboardingCasesTable)
        .where(and(eq(offboardingCasesTable.employeeId, employeeId), eq(offboardingCasesTable.status, "IN_PROGRESS")));
    return row ?? null;
}

export async function findOffboardingCaseForEmployee(employeeId: string, executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(offboardingCasesTable)
        .where(eq(offboardingCasesTable.employeeId, employeeId))
        .orderBy(desc(offboardingCasesTable.createdAt))
        .limit(1);
    return row ?? null;
}

export async function updateOffboardingCaseRow(
    caseId: string,
    values: Partial<Pick<OffboardingCaseRecord, "status" | "completedAt" | "reason" | "lastWorkingDate">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(offboardingCasesTable)
        .set(values)
        .where(eq(offboardingCasesTable.id, caseId))
        .returning();
    return row ?? null;
}

export async function listOffboardingTasks(caseId: string, executor: Executor = db) {
    return executor
        .select()
        .from(offboardingTasksTable)
        .where(eq(offboardingTasksTable.caseId, caseId))
        .orderBy(asc(offboardingTasksTable.sortOrder), asc(offboardingTasksTable.createdAt));
}

export async function findOffboardingTaskById(taskId: string, executor: Executor = db) {
    const [row] = await executor.select().from(offboardingTasksTable).where(eq(offboardingTasksTable.id, taskId));
    return row ?? null;
}

export async function updateOffboardingTaskRow(
    taskId: string,
    values: Partial<Pick<OffboardingTaskRecord, "isDone" | "doneAt" | "doneByUserId">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(offboardingTasksTable)
        .set(values)
        .where(eq(offboardingTasksTable.id, taskId))
        .returning();
    return row ?? null;
}

export async function listOffboardingCases(
    filter: { status?: OffboardingCaseStatus; offset: number; limit: number },
    executor: Executor = db,
) {
    const where = filter.status ? eq(offboardingCasesTable.status, filter.status) : undefined;
    const [cases, [{ total } = { total: 0 }]] = await Promise.all([
        executor
            .select({
                id: offboardingCasesTable.id,
                employeeId: offboardingCasesTable.employeeId,
                employeeName: employeesTable.firstName,
                employeeCode: employeesTable.employeeCode,
                employeeStatus: employeesTable.status,
                lastWorkingDate: offboardingCasesTable.lastWorkingDate,
                reason: offboardingCasesTable.reason,
                status: offboardingCasesTable.status,
                initiatedByUserId: offboardingCasesTable.initiatedByUserId,
                completedAt: offboardingCasesTable.completedAt,
                createdAt: offboardingCasesTable.createdAt,
                updatedAt: offboardingCasesTable.updatedAt,
            })
            .from(offboardingCasesTable)
            .innerJoin(employeesTable, eq(offboardingCasesTable.employeeId, employeesTable.id))
            .where(where)
            .orderBy(desc(offboardingCasesTable.createdAt))
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ total: count() }).from(offboardingCasesTable).where(where),
    ]);

    const taskStats = await executor
        .select({
            caseId: offboardingTasksTable.caseId,
            totalTasks: count(),
        })
        .from(offboardingTasksTable)
        .groupBy(offboardingTasksTable.caseId);
    const doneStats = await executor
        .select({
            caseId: offboardingTasksTable.caseId,
            doneTasks: count(),
        })
        .from(offboardingTasksTable)
        .where(eq(offboardingTasksTable.isDone, true))
        .groupBy(offboardingTasksTable.caseId);

    const totalMap = new Map(taskStats.map((row) => [row.caseId, row.totalTasks]));
    const doneMap = new Map(doneStats.map((row) => [row.caseId, row.doneTasks]));

    return {
        items: cases.map((row) => ({
            ...row,
            doneTasks: doneMap.get(row.id) ?? 0,
            totalTasks: totalMap.get(row.id) ?? 0,
        })),
        total,
    };
}

export async function countOpenOffboardingCases(executor: Executor = db) {
    const [{ total } = { total: 0 }] = await executor
        .select({ total: count() })
        .from(offboardingCasesTable)
        .where(eq(offboardingCasesTable.status, "IN_PROGRESS"));
    return total;
}
