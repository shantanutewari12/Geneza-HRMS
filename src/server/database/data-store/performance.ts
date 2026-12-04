import "server-only";
import { and, count, desc, eq, ne, type SQL } from "drizzle-orm";
import { employeesTable, goalsTable, performanceCyclesTable, performanceReviewsTable } from "@/drizzle/schemas";
import type { PerformanceCycleStatus, PerformanceReviewStatus } from "@/features/performance/constants";
import type { EmployeeScope } from "@/server/access-control/employee-scope";
import { db, type Database, type Transaction } from "@/server/database/client";
import { employeeScopeCondition } from "@/server/database/data-store/employee-scope-filter";

type Executor = Database | Transaction;

export type PerformanceCycleRecord = typeof performanceCyclesTable.$inferSelect;
export type NewPerformanceCycle = typeof performanceCyclesTable.$inferInsert;
export type GoalRecord = typeof goalsTable.$inferSelect;
export type NewGoal = typeof goalsTable.$inferInsert;
export type PerformanceReviewRecord = typeof performanceReviewsTable.$inferSelect;
export type NewPerformanceReview = typeof performanceReviewsTable.$inferInsert;

export async function insertPerformanceCycle(values: NewPerformanceCycle, executor: Executor = db) {
    const [row] = await executor.insert(performanceCyclesTable).values(values).returning();
    if (!row) throw new Error("Failed to create the performance cycle.");
    return row;
}

export async function findPerformanceCycleById(cycleId: string, executor: Executor = db) {
    const [row] = await executor.select().from(performanceCyclesTable).where(eq(performanceCyclesTable.id, cycleId));
    return row ?? null;
}

export async function findPerformanceCycleByYearQuarter(year: number, quarter: number, executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(performanceCyclesTable)
        .where(and(eq(performanceCyclesTable.year, year), eq(performanceCyclesTable.quarter, quarter)));
    return row ?? null;
}

export async function findOpenPerformanceCycle(executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(performanceCyclesTable)
        .where(eq(performanceCyclesTable.status, "OPEN"))
        .orderBy(desc(performanceCyclesTable.year), desc(performanceCyclesTable.quarter))
        .limit(1);
    return row ?? null;
}

export async function updatePerformanceCycleRow(
    cycleId: string,
    values: Partial<Pick<PerformanceCycleRecord, "status" | "label">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(performanceCyclesTable)
        .set(values)
        .where(eq(performanceCyclesTable.id, cycleId))
        .returning();
    return row ?? null;
}

export async function listPerformanceCycles(
    filter: { status?: PerformanceCycleStatus; offset: number; limit: number },
    executor: Executor = db,
) {
    const where = filter.status ? eq(performanceCyclesTable.status, filter.status) : undefined;
    const [items, [{ total } = { total: 0 }]] = await Promise.all([
        executor
            .select()
            .from(performanceCyclesTable)
            .where(where)
            .orderBy(desc(performanceCyclesTable.year), desc(performanceCyclesTable.quarter))
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ total: count() }).from(performanceCyclesTable).where(where),
    ]);
    return { items, total };
}

export async function insertGoal(values: NewGoal, executor: Executor = db) {
    const [row] = await executor.insert(goalsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the goal.");
    return row;
}

export async function findGoalById(goalId: string, executor: Executor = db) {
    const [row] = await executor.select().from(goalsTable).where(eq(goalsTable.id, goalId));
    return row ?? null;
}

export async function updateGoalRow(
    goalId: string,
    values: Partial<Pick<GoalRecord, "title" | "description" | "progress" | "status">>,
    executor: Executor = db,
) {
    const [row] = await executor.update(goalsTable).set(values).where(eq(goalsTable.id, goalId)).returning();
    return row ?? null;
}

function goalWhere(filter: { employeeId?: string; cycleId?: string }): SQL | undefined {
    return and(
        filter.employeeId ? eq(goalsTable.employeeId, filter.employeeId) : undefined,
        filter.cycleId ? eq(goalsTable.cycleId, filter.cycleId) : undefined,
    );
}

export async function listGoals(
    filter: { employeeId?: string; cycleId?: string; offset: number; limit: number },
    executor: Executor = db,
) {
    const where = goalWhere(filter);
    const [items, [{ total } = { total: 0 }]] = await Promise.all([
        executor
            .select({
                id: goalsTable.id,
                employeeId: goalsTable.employeeId,
                employeeName: employeesTable.firstName,
                cycleId: goalsTable.cycleId,
                title: goalsTable.title,
                description: goalsTable.description,
                progress: goalsTable.progress,
                status: goalsTable.status,
                createdByUserId: goalsTable.createdByUserId,
                createdAt: goalsTable.createdAt,
                updatedAt: goalsTable.updatedAt,
            })
            .from(goalsTable)
            .innerJoin(employeesTable, eq(goalsTable.employeeId, employeesTable.id))
            .where(where)
            .orderBy(desc(goalsTable.updatedAt))
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ total: count() }).from(goalsTable).where(where),
    ]);
    return { items, total };
}

export async function findReviewByEmployeeCycle(employeeId: string, cycleId: string, executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(performanceReviewsTable)
        .where(and(eq(performanceReviewsTable.employeeId, employeeId), eq(performanceReviewsTable.cycleId, cycleId)));
    return row ?? null;
}

export async function findReviewById(reviewId: string, executor: Executor = db) {
    const [row] = await executor.select().from(performanceReviewsTable).where(eq(performanceReviewsTable.id, reviewId));
    return row ?? null;
}

export async function upsertDraftReview(
    values: { employeeId: string; cycleId: string; selfReview: string | null },
    executor: Executor = db,
) {
    const existing = await findReviewByEmployeeCycle(values.employeeId, values.cycleId, executor);
    if (existing) {
        const [row] = await executor
            .update(performanceReviewsTable)
            .set({ selfReview: values.selfReview })
            .where(eq(performanceReviewsTable.id, existing.id))
            .returning();
        return row!;
    }
    const [row] = await executor
        .insert(performanceReviewsTable)
        .values({
            employeeId: values.employeeId,
            cycleId: values.cycleId,
            selfReview: values.selfReview,
            status: "DRAFT",
        })
        .returning();
    if (!row) throw new Error("Failed to create the performance review.");
    return row;
}

export async function updateReviewRow(
    reviewId: string,
    values: Partial<
        Pick<
            PerformanceReviewRecord,
            "selfReview" | "managerFeedback" | "managerEmployeeId" | "status" | "submittedAt" | "completedAt"
        >
    >,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(performanceReviewsTable)
        .set(values)
        .where(eq(performanceReviewsTable.id, reviewId))
        .returning();
    return row ?? null;
}

export type TeamReviewRow = {
    reviewId: string | null;
    employeeId: string;
    employeeName: string;
    cycleId: string;
    selfReview: string | null;
    managerFeedback: string | null;
    status: PerformanceReviewStatus | null;
    submittedAt: Date | null;
    completedAt: Date | null;
    goalCount: number;
};

export async function listTeamReviews(
    filter: {
        cycleId: string;
        scope: EmployeeScope;
        excludeEmployeeId?: string | null;
        offset: number;
        limit: number;
    },
    executor: Executor = db,
) {
    const scopeCondition = employeeScopeCondition(filter.scope);
    const where = and(
        scopeCondition,
        filter.excludeEmployeeId ? ne(employeesTable.id, filter.excludeEmployeeId) : undefined,
        ne(employeesTable.status, "EXITED"),
    );

    const [employeeRows, [{ total } = { total: 0 }]] = await Promise.all([
        executor
            .select({
                employeeId: employeesTable.id,
                employeeName: employeesTable.firstName,
                reviewId: performanceReviewsTable.id,
                selfReview: performanceReviewsTable.selfReview,
                managerFeedback: performanceReviewsTable.managerFeedback,
                status: performanceReviewsTable.status,
                submittedAt: performanceReviewsTable.submittedAt,
                completedAt: performanceReviewsTable.completedAt,
            })
            .from(employeesTable)
            .leftJoin(
                performanceReviewsTable,
                and(
                    eq(performanceReviewsTable.employeeId, employeesTable.id),
                    eq(performanceReviewsTable.cycleId, filter.cycleId),
                ),
            )
            .where(where)
            .orderBy(employeesTable.firstName)
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ total: count() }).from(employeesTable).where(where),
    ]);

    const goalCounts = await executor
        .select({
            employeeId: goalsTable.employeeId,
            total: count(),
        })
        .from(goalsTable)
        .where(eq(goalsTable.cycleId, filter.cycleId))
        .groupBy(goalsTable.employeeId);
    const goalMap = new Map(goalCounts.map((row) => [row.employeeId, row.total]));

    return {
        items: employeeRows.map((row) => ({
            reviewId: row.reviewId,
            employeeId: row.employeeId,
            employeeName: row.employeeName,
            cycleId: filter.cycleId,
            selfReview: row.selfReview,
            managerFeedback: row.managerFeedback,
            status: row.status,
            submittedAt: row.submittedAt,
            completedAt: row.completedAt,
            goalCount: goalMap.get(row.employeeId) ?? 0,
        })),
        total,
    };
}
