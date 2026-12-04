import type { Metadata } from "next";
import { MyProfileRequests } from "@/features/profile-requests/components/my-profile-requests";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Profile change requests" };
export const dynamic = "force-dynamic";

export default async function ProfileRequestsPage() {
    const actor = await requirePagePermission("employee:view:self");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Profile change requests</h1>
                <p className="text-sm text-muted-foreground">
                    Ask HR to update phone, address, or emergency contact details.
                </p>
            </div>
            {actor.employeeId ? (
                <MyProfileRequests />
            ) : (
                <p className="rounded-lg border p-6 text-sm text-muted-foreground">
                    Your account is not linked to an employee record.
                </p>
            )}
        </div>
    );
}
