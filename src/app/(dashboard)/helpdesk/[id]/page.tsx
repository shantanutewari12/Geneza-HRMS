import type { Metadata } from "next";
import { HelpdeskDetail } from "@/features/helpdesk/components/helpdesk-detail";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Ticket" };
export const dynamic = "force-dynamic";

export default async function HelpdeskTicketPage({ params }: { params: Promise<{ id: string }> }) {
    await requirePagePermission(["helpdesk:create", "helpdesk:manage"]);
    const { id } = await params;

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Ticket</h1>
                <p className="text-sm text-muted-foreground">Conversation and status for this request.</p>
            </div>
            <HelpdeskDetail ticketId={id} />
        </div>
    );
}
