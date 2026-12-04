import type { Metadata } from "next";
import Link from "next/link";
import { AiChat } from "@/features/ai-assistant/components/ai-chat";
import { Button } from "@/components/ui/button";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Ask AI" };
export const dynamic = "force-dynamic";

export default async function AiAssistantPage() {
    const actor = await requirePagePermission("ai:ask");
    const canManage = actor.permissions.has("ai:manage-documents");

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight">Ask AI</h1>
                    <p className="text-sm text-muted-foreground">
                        Geneza AI answers from indexed HR policy documents only — it will not invent policy.
                    </p>
                </div>
                {canManage ? (
                    <Button variant="outline" nativeButton={false} render={<Link href="/ai/manage" />}>
                        Manage policies
                    </Button>
                ) : null}
            </div>
            <AiChat />
        </div>
    );
}
