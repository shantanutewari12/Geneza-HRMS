import type { Metadata } from "next";
import { AuditLogsTable } from "@/features/audit/components/audit-logs-table";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Audit logs" };

export default async function AuditLogsPage() {
    await requirePagePermission("audit:view");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Audit logs</h1>
                <p className="text-sm text-muted-foreground">
                    An append-only record of sensitive actions. Entries cannot be edited or deleted.
                </p>
            </div>
            <AuditLogsTable />
        </div>
    );
}
