"use server";

import { listAuditLogsSchema } from "@/features/audit/schemas";
import { getTotalPages, normalizePagination, type Paginated } from "@/lib/pagination";
import { secureAction } from "@/server/actions/secure";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";

export const getAuditLogsAction = secureAction({
    permission: "audit:view",
    schema: listAuditLogsSchema,
    handler: async ({ input }) => {
        const { page, pageSize, offset } = normalizePagination(input);
        const { items, total } = await listAuditLogs({
            offset,
            limit: pageSize,
            action: input.action,
            entityType: input.entityType,
        });
        return { items, total, page, pageSize, totalPages: getTotalPages(total, pageSize) } satisfies Paginated<
            (typeof items)[number]
        >;
    },
});
