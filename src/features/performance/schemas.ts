import { z } from "zod";
import { GOAL_STATUSES, PERFORMANCE_CYCLE_STATUSES } from "@/features/performance/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

export const listCyclesSchema = z.object({
    status: z.enum(PERFORMANCE_CYCLE_STATUSES).optional(),
    ...pagination,
});

export const cycleIdSchema = z.object({ cycleId: z.uuid() });

export const createCycleSchema = z.object({
    label: z.string().trim().min(1, "Enter a label").max(80),
    year: z.number().int().min(2000).max(2100),
    quarter: z.number().int().min(1).max(4),
});

export const updateCycleStatusSchema = z.object({
    cycleId: z.uuid(),
    status: z.enum(PERFORMANCE_CYCLE_STATUSES),
});

export const listGoalsSchema = z.object({
    cycleId: z.uuid().optional(),
    employeeId: z.uuid().optional(),
    ...pagination,
});

export const createGoalSchema = z.object({
    cycleId: z.uuid(),
    title: z.string().trim().min(1, "Enter a title").max(160),
    description: z
        .string()
        .trim()
        .max(5000)
        .nullish()
        .transform((value) => (value ? value : null)),
    employeeId: z.uuid().optional(),
});

export const updateGoalSchema = z.object({
    goalId: z.uuid(),
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(5000).nullish(),
    progress: z.number().int().min(0).max(100).optional(),
    status: z.enum(GOAL_STATUSES).optional(),
});

export const getMyPerformanceSchema = z.object({
    cycleId: z.uuid().optional(),
});

export const listTeamPerformanceSchema = z.object({
    cycleId: z.uuid().optional(),
    ...pagination,
});

export const saveSelfReviewSchema = z.object({
    cycleId: z.uuid(),
    selfReview: z.string().trim().min(1, "Write your self-review").max(10_000),
});

export const submitReviewSchema = z.object({
    cycleId: z.uuid(),
});

export const completeReviewSchema = z.object({
    reviewId: z.uuid(),
    managerFeedback: z.string().trim().min(1, "Enter manager feedback").max(10_000),
});

export type ListCyclesInput = z.input<typeof listCyclesSchema>;
export type CreateCycleInput = z.input<typeof createCycleSchema>;
export type UpdateCycleStatusInput = z.input<typeof updateCycleStatusSchema>;
export type ListGoalsInput = z.input<typeof listGoalsSchema>;
export type CreateGoalInput = z.input<typeof createGoalSchema>;
export type UpdateGoalInput = z.input<typeof updateGoalSchema>;
export type GetMyPerformanceInput = z.input<typeof getMyPerformanceSchema>;
export type ListTeamPerformanceInput = z.input<typeof listTeamPerformanceSchema>;
export type SaveSelfReviewInput = z.input<typeof saveSelfReviewSchema>;
export type SubmitReviewInput = z.input<typeof submitReviewSchema>;
export type CompleteReviewInput = z.input<typeof completeReviewSchema>;
