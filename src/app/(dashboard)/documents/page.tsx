import type { Metadata } from "next";
import { DocumentsPage } from "@/features/documents/components/documents-page";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Documents" };
export const dynamic = "force-dynamic";

export default async function DocumentsRoute() {
    const actor = await requirePagePermission(["employee:view:self", "document:manage"]);
    const canManage = actor.permissions.has("document:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Documents</h1>
                <p className="text-sm text-muted-foreground">
                    {canManage
                        ? "Manage employee documents across the organisation."
                        : "View and upload your own employment documents."}
                </p>
            </div>
            <DocumentsPage canManage={canManage} defaultEmployeeId={actor.employeeId ?? undefined} />
        </div>
    );
}
