import "server-only";
import type {
    completeReviewSchema,
    createCycleSchema,
    createGoalSchema,
    getMyPerformanceSchema,
    listCyclesSchema,
    listGoalsSchema,
    listTeamPerformanceSchema,
    saveSelfReviewSchema,
    submitReviewSchema,
    updateCycleStatusSchema,
    updateGoalSchema,
} from "@/features/performance/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { canAccessEmployee, resolveEmployeeScope } from "@/server/access-control/employee-scope";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { findEmployeeById } from "@/server/database/data-store/employees";
import {
    findGoalById,
    findOpenPerformanceCycle,
    findPerformanceCycleById,
    findPerformanceCycleByYearQuarter,
    findReviewByEmployeeCycle,
    findReviewById,
    insertGoal,
    insertPerformanceCycle,
    listGoals,
    listPerformanceCycles,
    listTeamReviews,
    updateGoalRow,
    updatePerformanceCycleRow,
    updateReviewRow,
    upsertDraftReview,
} from "@/server/database/data-store/performance";
import type { z } from "zod";

type CreateCycleData = z.output<typeof createCycleSchema>;
type UpdateCycleData = z.output<typeof updateCycleStatusSchema>;
type ListCyclesInput = z.output<typeof listCyclesSchema>;
type CreateGoalData = z.output<typeof createGoalSchema>;
type UpdateGoalData = z.output<typeof updateGoalSchema>;
type ListGoalsInput = z.output<typeof listGoalsSchema>;
type MyPerfInput = z.output<typeof getMyPerformanceSchema>;
type TeamPerfInput = z.output<typeof listTeamPerformanceSchema>;
type SaveSelfData = z.output<typeof saveSelfReviewSchema>;
type SubmitData = z.output<typeof submitReviewSchema>;
type CompleteData = z.output<typeof completeReviewSchema>;

function canViewSelf(actor: Actor) {
    return actor.permissions.has("performance:view:self") || canManage(actor);
}

function canManage(actor: Actor) {
    return actor.permissions.has("performance:manage") || actor.permissions.has("employee:manage");
}

function canViewTeam(actor: Actor) {
    return (
        canManage(actor) ||
        actor.permissions.has("employee:view:team") ||
        actor.permissions.has("employee:view:department") ||
        actor.permissions.has("employee:view:all")
    );
}

async function requireOpenCycle(cycleId: string) {
    const cycle = await findPerformanceCycleById(cycleId);
    if (!cycle) throw new NotFoundError("Performance cycle not found.");
    if (cycle.status !== "OPEN") throw new ConflictError("This performance cycle is closed.");
    return cycle;
}

function toCycleView(cycle: NonNullable<Awaited<ReturnType<typeof findPerformanceCycleById>>>) {
    return {
        id: cycle.id,
        label: cycle.label,
        year: cycle.year,
        quarter: cycle.quarter,
        status: cycle.status,
        createdAt: cycle.createdAt.toISOString(),
        updatedAt: cycle.updatedAt.toISOString(),
    };
}

export async function listPerformanceCyclesForActor({ actor, filter }: { actor: Actor; filter: ListCyclesInput }) {
    if (!canViewSelf(actor) && !canManage(actor)) {
        throw new ForbiddenError("You cannot view performance cycles.");
    }
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listPerformanceCycles({
        status: filter.status,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map(toCycleView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function createPerformanceCycle({ actor, input }: { actor: Actor; input: CreateCycleData }) {
    if (!canManage(actor)) throw new ForbiddenError("Only HR can open performance cycles.");
    const existing = await findPerformanceCycleByYearQuarter(input.year, input.quarter);
    if (existing) throw new ConflictError("A cycle for that year and quarter already exists.");

    const row = await insertPerformanceCycle({
        label: input.label,
        year: input.year,
        quarter: input.quarter,
        status: "OPEN",
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "PERFORMANCE_CYCLE_CREATED",
        entityType: "performance_cycle",
        entityId: row.id,
        after: { label: row.label, year: row.year, quarter: row.quarter, status: row.status },
    });

    return toCycleView(row);
}

export async function updatePerformanceCycleStatus({ actor, input }: { actor: Actor; input: UpdateCycleData }) {
    if (!canManage(actor)) throw new ForbiddenError("Only HR can update performance cycles.");
    const current = await findPerformanceCycleById(input.cycleId);
    if (!current) throw new NotFoundError("Performance cycle not found.");

    const updated = await updatePerformanceCycleRow(current.id, { status: input.status });
    if (!updated) throw new NotFoundError("Performance cycle not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "PERFORMANCE_CYCLE_UPDATED",
        entityType: "performance_cycle",
        entityId: current.id,
        before: { status: current.status },
        after: { status: updated.status },
    });

    return toCycleView(updated);
}

export async function createGoal({ actor, input }: { actor: Actor; input: CreateGoalData }) {
    if (!canViewSelf(actor) && !canManage(actor)) throw new ForbiddenError("You cannot create goals.");
    const cycle = await requireOpenCycle(input.cycleId);

    let employeeId = actor.employeeId;
    if (input.employeeId && input.employeeId !== actor.employeeId) {
        if (!canManage(actor)) throw new ForbiddenError("You can only create goals for yourself.");
        employeeId = input.employeeId;
    }
    if (!employeeId) throw new ForbiddenError("An employee profile is required.");

    const row = await insertGoal({
        employeeId,
        cycleId: cycle.id,
        title: input.title,
        description: input.description,
        progress: 0,
        status: "NOT_STARTED",
        createdByUserId: actor.userId,
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "GOAL_CREATED",
        entityType: "goal",
        entityId: row.id,
        after: { title: row.title, employeeId: row.employeeId, cycleId: row.cycleId },
    });

    return {
        id: row.id,
        employeeId: row.employeeId,
        cycleId: row.cycleId,
        title: row.title,
        description: row.description,
        progress: row.progress,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}

export async function updateGoal({ actor, input }: { actor: Actor; input: UpdateGoalData }) {
    const goal = await findGoalById(input.goalId);
    if (!goal) throw new NotFoundError("Goal not found.");

    const isOwner = actor.employeeId === goal.employeeId;
    if (!isOwner && !canManage(actor)) throw new ForbiddenError("You cannot update this goal.");

    const cycle = await findPerformanceCycleById(goal.cycleId);
    if (!cycle) throw new NotFoundError("Performance cycle not found.");
    if (cycle.status !== "OPEN" && !canManage(actor)) {
        throw new ConflictError("This performance cycle is closed.");
    }

    const updated = await updateGoalRow(goal.id, {
        title: input.title,
        description: input.description === undefined ? undefined : input.description ? input.description : null,
        progress: input.progress,
        status: input.status,
    });
    if (!updated) throw new NotFoundError("Goal not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "GOAL_UPDATED",
        entityType: "goal",
        entityId: goal.id,
        before: { progress: goal.progress, status: goal.status, title: goal.title },
        after: { progress: updated.progress, status: updated.status, title: updated.title },
    });

    return {
        id: updated.id,
        employeeId: updated.employeeId,
        cycleId: updated.cycleId,
        title: updated.title,
        description: updated.description,
        progress: updated.progress,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
    };
}

export async function listGoalsForActor({ actor, filter }: { actor: Actor; filter: ListGoalsInput }) {
    if (!canViewSelf(actor) && !canManage(actor) && !canViewTeam(actor)) {
        throw new ForbiddenError("You cannot view goals.");
    }

    let employeeId = filter.employeeId;
    if (!canManage(actor)) {
        if (employeeId && employeeId !== actor.employeeId) {
            const target = await findEmployeeById(employeeId);
            if (!target) throw new NotFoundError("Employee not found.");
            if (
                !canAccessEmployee(
                    actor,
                    {
                        employeeId: target.id,
                        departmentId: target.departmentId,
                        managerId: target.managerId,
                        teamLeadId: target.teamLeadId,
                    },
                    "employee",
                    "view",
                )
            ) {
                throw new ForbiddenError("You cannot view goals for that employee.");
            }
        } else {
            employeeId = actor.employeeId ?? undefined;
            if (!employeeId) throw new ForbiddenError("An employee profile is required.");
        }
    }

    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listGoals({
        employeeId,
        cycleId: filter.cycleId,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map((item) => ({
            id: item.id,
            employeeId: item.employeeId,
            employeeName: item.employeeName,
            cycleId: item.cycleId,
            title: item.title,
            description: item.description,
            progress: item.progress,
            status: item.status,
            createdAt: item.createdAt.toISOString(),
            updatedAt: item.updatedAt.toISOString(),
        })),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function getMyPerformance({ actor, filter }: { actor: Actor; filter: MyPerfInput }) {
    if (!canViewSelf(actor)) throw new ForbiddenError("You cannot view performance.");
    if (!actor.employeeId) throw new ForbiddenError("An employee profile is required.");

    const cycle = filter.cycleId ? await findPerformanceCycleById(filter.cycleId) : await findOpenPerformanceCycle();
    if (!cycle) {
        return { cycle: null, goals: [], review: null };
    }

    const { items: goals } = await listGoals({
        employeeId: actor.employeeId,
        cycleId: cycle.id,
        offset: 0,
        limit: 100,
    });
    const review = await findReviewByEmployeeCycle(actor.employeeId, cycle.id);

    return {
        cycle: toCycleView(cycle),
        goals: goals.map((item) => ({
            id: item.id,
            employeeId: item.employeeId,
            employeeName: item.employeeName,
            cycleId: item.cycleId,
            title: item.title,
            description: item.description,
            progress: item.progress,
            status: item.status,
            createdAt: item.createdAt.toISOString(),
            updatedAt: item.updatedAt.toISOString(),
        })),
        review: review
            ? {
                  id: review.id,
                  employeeId: review.employeeId,
                  cycleId: review.cycleId,
                  selfReview: review.selfReview,
                  managerFeedback: review.managerFeedback,
                  managerEmployeeId: review.managerEmployeeId,
                  status: review.status,
                  submittedAt: review.submittedAt?.toISOString() ?? null,
                  completedAt: review.completedAt?.toISOString() ?? null,
              }
            : null,
    };
}

export async function listTeamPerformance({ actor, filter }: { actor: Actor; filter: TeamPerfInput }) {
    if (!canViewTeam(actor)) throw new ForbiddenError("You cannot view team performance.");

    const cycle = filter.cycleId ? await findPerformanceCycleById(filter.cycleId) : await findOpenPerformanceCycle();
    if (!cycle) {
        return {
            cycle: null,
            items: [],
            total: 0,
            page: 1,
            pageSize: 20,
            totalPages: 0,
        };
    }

    const { page, pageSize, offset } = normalizePagination(filter);
    const scope = canManage(actor)
        ? { all: true, selfEmployeeId: null, managedBy: null, ledBy: null, departmentIds: [] as string[] }
        : resolveEmployeeScope(actor, "employee", "view");

    const { items, total } = await listTeamReviews({
        cycleId: cycle.id,
        scope,
        excludeEmployeeId: actor.employeeId,
        offset,
        limit: pageSize,
    });

    return {
        cycle: toCycleView(cycle),
        items: items.map((item) => ({
            reviewId: item.reviewId,
            employeeId: item.employeeId,
            employeeName: item.employeeName,
            cycleId: item.cycleId,
            selfReview: item.selfReview,
            managerFeedback: item.managerFeedback,
            status: item.status,
            submittedAt: item.submittedAt?.toISOString() ?? null,
            completedAt: item.completedAt?.toISOString() ?? null,
            goalCount: item.goalCount,
        })),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function saveSelfReview({ actor, input }: { actor: Actor; input: SaveSelfData }) {
    if (!canViewSelf(actor)) throw new ForbiddenError("You cannot update your review.");
    if (!actor.employeeId) throw new ForbiddenError("An employee profile is required.");
    await requireOpenCycle(input.cycleId);

    const existing = await findReviewByEmployeeCycle(actor.employeeId, input.cycleId);
    if (existing && (existing.status === "SUBMITTED" || existing.status === "COMPLETED")) {
        throw new ConflictError("This review has already been submitted.");
    }

    const review = await upsertDraftReview({
        employeeId: actor.employeeId,
        cycleId: input.cycleId,
        selfReview: input.selfReview,
    });

    return {
        id: review.id,
        employeeId: review.employeeId,
        cycleId: review.cycleId,
        selfReview: review.selfReview,
        managerFeedback: review.managerFeedback,
        status: review.status,
        submittedAt: review.submittedAt?.toISOString() ?? null,
        completedAt: review.completedAt?.toISOString() ?? null,
    };
}

export async function submitSelfReview({ actor, input }: { actor: Actor; input: SubmitData }) {
    if (!canViewSelf(actor)) throw new ForbiddenError("You cannot submit your review.");
    if (!actor.employeeId) throw new ForbiddenError("An employee profile is required.");
    await requireOpenCycle(input.cycleId);

    let review = await findReviewByEmployeeCycle(actor.employeeId, input.cycleId);
    if (!review || !review.selfReview?.trim()) {
        throw new ConflictError("Write your self-review before submitting.");
    }
    if (review.status === "SUBMITTED" || review.status === "COMPLETED") {
        throw new ConflictError("This review has already been submitted.");
    }

    review = (await updateReviewRow(review.id, {
        status: "SUBMITTED",
        submittedAt: new Date(),
    }))!;

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "PERFORMANCE_REVIEW_SUBMITTED",
        entityType: "performance_review",
        entityId: review.id,
        after: { cycleId: review.cycleId, status: review.status },
    });

    return {
        id: review.id,
        employeeId: review.employeeId,
        cycleId: review.cycleId,
        selfReview: review.selfReview,
        managerFeedback: review.managerFeedback,
        status: review.status,
        submittedAt: review.submittedAt?.toISOString() ?? null,
        completedAt: review.completedAt?.toISOString() ?? null,
    };
}

export async function completePerformanceReview({ actor, input }: { actor: Actor; input: CompleteData }) {
    if (!canViewTeam(actor)) throw new ForbiddenError("You cannot complete reviews.");

    const review = await findReviewById(input.reviewId);
    if (!review) throw new NotFoundError("Review not found.");
    if (review.status === "COMPLETED") throw new ConflictError("This review is already completed.");
    if (review.status !== "SUBMITTED" && !canManage(actor)) {
        throw new ConflictError("The employee must submit their self-review first.");
    }

    // Managers cannot complete their own review.
    if (actor.employeeId && review.employeeId === actor.employeeId) {
        throw new ForbiddenError("You cannot provide manager feedback on your own review.");
    }

    const employee = await findEmployeeById(review.employeeId);
    if (!employee) throw new NotFoundError("Employee not found.");

    if (!canManage(actor)) {
        if (
            !canAccessEmployee(
                actor,
                {
                    employeeId: employee.id,
                    departmentId: employee.departmentId,
                    managerId: employee.managerId,
                    teamLeadId: employee.teamLeadId,
                },
                "employee",
                "view",
            )
        ) {
            throw new ForbiddenError("You cannot complete this review.");
        }
    }

    const updated = await updateReviewRow(review.id, {
        managerFeedback: input.managerFeedback,
        managerEmployeeId: actor.employeeId,
        status: "COMPLETED",
        completedAt: new Date(),
        submittedAt: review.submittedAt ?? new Date(),
    });
    if (!updated) throw new NotFoundError("Review not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "PERFORMANCE_REVIEW_COMPLETED",
        entityType: "performance_review",
        entityId: review.id,
        after: { status: updated.status, managerEmployeeId: updated.managerEmployeeId },
    });

    return {
        id: updated.id,
        employeeId: updated.employeeId,
        cycleId: updated.cycleId,
        selfReview: updated.selfReview,
        managerFeedback: updated.managerFeedback,
        status: updated.status,
        submittedAt: updated.submittedAt?.toISOString() ?? null,
        completedAt: updated.completedAt?.toISOString() ?? null,
    };
}
