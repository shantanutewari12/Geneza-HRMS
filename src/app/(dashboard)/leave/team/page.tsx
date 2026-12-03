import type { Metadata } from "next";
import { istDateKey } from "@/features/attendance/utils/ist";
import { TeamLeave } from "@/features/leave/components/team-leave";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Team leave" };
export const dynamic = "force-dynamic";

const APPROVE = [
    "leave:approve:delegated",
    "leave:approve:team",
    "leave:approve:department",
    "leave:approve:all",
] as const;
const VIEW = ["leave:view:team", "leave:view:department", "leave:view:all"] as const;

export default async function TeamLeavePage() {
    const actor = await requirePagePermission([...APPROVE, ...VIEW]);
    const today = istDateKey(new Date());
    const canApprove = APPROVE.some((permission) => actor.permissions.has(permission));
    const canViewTeam = VIEW.some((permission) => actor.permissions.has(permission));

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Team leave</h1>
                <p className="text-sm text-muted-foreground">
                    Decide leave requests and see how much leave the people you manage have left.
                </p>
            </div>
            <TeamLeave canApprove={canApprove} canViewTeam={canViewTeam} currentYear={Number(today.slice(0, 4))} />
        </div>
    );
}
