import type { Metadata } from "next";
import { AnnouncementsManage } from "@/features/announcements/components/announcements-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Manage announcements" };
export const dynamic = "force-dynamic";

export default async function AnnouncementsManagePage() {
    await requirePagePermission("announcement:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Manage announcements</h1>
                <p className="text-sm text-muted-foreground">Create, update, and deactivate notices.</p>
            </div>
            <AnnouncementsManage />
        </div>
    );
}
