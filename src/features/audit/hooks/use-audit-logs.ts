"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ListAuditLogsInput } from "@/features/audit/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import { getAuditLogsAction } from "@/server/actions/audit-actions";

export function useGetAuditLogs(filter: ListAuditLogsInput) {
    return useQuery({
        queryKey: queryKeys.auditLogs.withFilter(filter),
        queryFn: async () => unwrapAction(await getAuditLogsAction(filter)),
        placeholderData: keepPreviousData,
    });
}
