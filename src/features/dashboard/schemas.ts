import { z } from "zod";

export const emptyDashboardSchema = z.object({});

export const listApprovalsSchema = z.object({
    tab: z.enum(["leave", "timesheet", "profile", "attendance"]).optional(),
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
});

export type ListApprovalsInput = z.input<typeof listApprovalsSchema>;
