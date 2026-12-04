import type { Metadata } from "next";
import { ProfileRequestsManage } from "@/features/profile-requests/components/profile-requests-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Review profile changes" };
export const dynamic = "force-dynamic";

export default async function ProfileRequestsManagePage() {
    await requirePagePermission("employee:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Review profile changes</h1>
                <p className="text-sm text-muted-foreground">
                    Approve to apply requested personal details, or reject with a note.
                </p>
            </div>
            <ProfileRequestsManage />
        </div>
    );
}
