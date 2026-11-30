import { z } from "zod";
import { AUDIT_ACTIONS } from "@/features/audit/constants";

export const listAuditLogsSchema = z.object({
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
    action: z.enum(AUDIT_ACTIONS).optional(),
    entityType: z.string().trim().min(1).max(50).optional(),
});

export type ListAuditLogsInput = z.infer<typeof listAuditLogsSchema>;
