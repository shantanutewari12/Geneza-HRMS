import type { Metadata } from "next";
import { AnnouncementsList } from "@/features/announcements/components/announcements-list";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Announcements" };
export const dynamic = "force-dynamic";

export default async function AnnouncementsPage() {
    await requirePagePermission("announcement:view");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Announcements</h1>
                <p className="text-sm text-muted-foreground">Company and department notices.</p>
            </div>
            <AnnouncementsList />
        </div>
    );
}
