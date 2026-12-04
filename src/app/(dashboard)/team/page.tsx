import type { Metadata } from "next";
import { TeamOverview } from "@/features/team/components/team-overview";
import { requirePagePermission } from "@/server/access-control/guards";
import { getTeamOverview } from "@/server/services/dashboard";

export const metadata: Metadata = { title: "Team" };
export const dynamic = "force-dynamic";

const TEAM_PERMS = [
    "employee:view:team",
    "employee:view:department",
    "employee:view:all",
    "attendance:view:team",
    "attendance:view:department",
    "attendance:view:all",
] as const;

export default async function TeamPage() {
    const actor = await requirePagePermission(TEAM_PERMS);
    const overview = await getTeamOverview({ actor });

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Team</h1>
                <p className="text-sm text-muted-foreground">
                    People in your scope, today&apos;s attendance snapshot, and shortcuts into leave and attendance.
                </p>
            </div>
            <TeamOverview
                memberCount={overview.memberCount}
                members={overview.members}
                todayAttendance={overview.todayAttendance}
                pendingLeaveApprovals={overview.pendingLeaveApprovals}
                pendingTimesheetApprovals={overview.pendingTimesheetApprovals}
            />
        </div>
    );
}
