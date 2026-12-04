import type { Metadata } from "next";
import { HelpdeskManage } from "@/features/helpdesk/components/helpdesk-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Helpdesk queue" };
export const dynamic = "force-dynamic";

export default async function HelpdeskManagePage() {
    await requirePagePermission("helpdesk:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Helpdesk queue</h1>
                <p className="text-sm text-muted-foreground">Assign and resolve tickets across the company.</p>
            </div>
            <HelpdeskManage />
        </div>
    );
}
