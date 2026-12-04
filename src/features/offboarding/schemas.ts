import { z } from "zod";
import { OFFBOARDING_CASE_STATUSES } from "@/features/offboarding/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

export const listOffboardingCasesSchema = z.object({
    status: z.enum(OFFBOARDING_CASE_STATUSES).optional(),
    ...pagination,
});

export const caseIdSchema = z.object({ caseId: z.uuid() });

export const initiateOffboardingSchema = z.object({
    employeeId: z.uuid(),
    lastWorkingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
    reason: z
        .string()
        .trim()
        .max(2000)
        .nullish()
        .transform((value) => (value ? value : null)),
});

export const toggleOffboardingTaskSchema = z.object({
    taskId: z.uuid(),
    isDone: z.boolean(),
});

export const completeOffboardingSchema = z.object({
    caseId: z.uuid(),
    force: z.boolean().optional().default(false),
});

export const cancelOffboardingSchema = caseIdSchema;

export type ListOffboardingCasesInput = z.input<typeof listOffboardingCasesSchema>;
export type InitiateOffboardingInput = z.input<typeof initiateOffboardingSchema>;
export type ToggleOffboardingTaskInput = z.input<typeof toggleOffboardingTaskSchema>;
export type CompleteOffboardingInput = z.input<typeof completeOffboardingSchema>;
