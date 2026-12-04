import type { Metadata } from "next";
import { MyHelpdesk } from "@/features/helpdesk/components/my-helpdesk";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Helpdesk" };
export const dynamic = "force-dynamic";

export default async function HelpdeskPage() {
    await requirePagePermission(["helpdesk:create", "helpdesk:manage"]);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Helpdesk</h1>
                <p className="text-sm text-muted-foreground">Raise and track IT, HR, and admin tickets.</p>
            </div>
            <MyHelpdesk />
        </div>
    );
}
