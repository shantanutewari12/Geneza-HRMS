import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { onboardingTasksTable } from "@/drizzle/schemas";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type OnboardingTaskRecord = typeof onboardingTasksTable.$inferSelect;

export async function insertOnboardingTasks(employeeId: string, titles: readonly string[], executor: Executor = db) {
    if (titles.length === 0) return;
    await executor
        .insert(onboardingTasksTable)
        .values(titles.map((title, index) => ({ employeeId, title, sortOrder: index })));
}

export async function listOnboardingTasks(
    employeeId: string,
    executor: Executor = db,
): Promise<OnboardingTaskRecord[]> {
    return executor
        .select()
        .from(onboardingTasksTable)
        .where(eq(onboardingTasksTable.employeeId, employeeId))
        .orderBy(asc(onboardingTasksTable.sortOrder), asc(onboardingTasksTable.createdAt));
}

export async function findOnboardingTaskForUpdate(taskId: string, executor: Transaction) {
    const [row] = await executor
        .select()
        .from(onboardingTasksTable)
        .where(eq(onboardingTasksTable.id, taskId))
        .for("update");
    return row ?? null;
}

export async function setOnboardingTaskState(
    taskId: string,
    state: { completed: boolean; completedByUserId: string | null },
    executor: Executor = db,
) {
    await executor
        .update(onboardingTasksTable)
        .set(
            state.completed
                ? { status: "COMPLETED", completedAt: new Date(), completedByUserId: state.completedByUserId }
                : { status: "PENDING", completedAt: null, completedByUserId: null },
        )
        .where(eq(onboardingTasksTable.id, taskId));
}

export async function countPendingOnboardingTasks(employeeId: string, executor: Executor = db) {
    const rows = await executor
        .select({ id: onboardingTasksTable.id })
        .from(onboardingTasksTable)
        .where(and(eq(onboardingTasksTable.employeeId, employeeId), eq(onboardingTasksTable.status, "PENDING")));
    return rows.length;
}
