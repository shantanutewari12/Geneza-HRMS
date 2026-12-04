import type { Metadata } from "next";
import { AiDocumentsManage } from "@/features/ai-assistant/components/ai-documents-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "AI policy library" };
export const dynamic = "force-dynamic";

export default async function AiManagePage() {
    await requirePagePermission("ai:manage-documents");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">AI policy library</h1>
                <p className="text-sm text-muted-foreground">
                    Upload and reindex general HR policies for the assistant. Do not index payslips or private employee
                    files. Employees open Ask AI from the chat button in the bottom-right corner.
                </p>
            </div>
            <AiDocumentsManage />
        </div>
    );
}
