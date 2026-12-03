import type { Metadata } from "next";
import { istDateKey } from "@/features/attendance/utils/ist";
import { LeaveAdmin } from "@/features/leave/components/leave-admin";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Leave admin" };
export const dynamic = "force-dynamic";

export default async function LeaveAdminPage() {
    const actor = await requirePagePermission(["leave:manage-types", "leave:override"]);
    const today = istDateKey(new Date());

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Leave admin</h1>
                <p className="text-sm text-muted-foreground">
                    Set up leave types, record or adjust leave for employees and run the year-end carry forward.
                </p>
            </div>
            <LeaveAdmin
                canManageTypes={actor.permissions.has("leave:manage-types")}
                canOverride={actor.permissions.has("leave:override")}
                currentYear={Number(today.slice(0, 4))}
            />
        </div>
    );
}
