import type { Metadata } from "next";
import { LeaveHome } from "@/features/leave/components/leave-home";
import { istDateKey } from "@/features/attendance/utils/ist";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "My leave" };
export const dynamic = "force-dynamic";

export default async function MyLeavePage() {
    const actor = await requirePagePermission("leave:view:self");
    const today = istDateKey(new Date());

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">My leave</h1>
                <p className="text-sm text-muted-foreground">
                    Check your balance, apply for leave, follow your requests and see who is out.
                </p>
            </div>
            {actor.employeeId ? (
                <LeaveHome today={today} />
            ) : (
                <p className="rounded-lg border p-6 text-sm text-muted-foreground">
                    Your account is not linked to an employee record, so there is no leave to show. Ask HR to link it.
                </p>
            )}
        </div>
    );
}
