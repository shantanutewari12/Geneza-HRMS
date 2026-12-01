import type { Metadata } from "next";
import { TeamAttendance } from "@/features/attendance/components/team-attendance";
import { istDateKey } from "@/features/attendance/utils/ist";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Team attendance" };
export const dynamic = "force-dynamic";

export default async function TeamAttendancePage() {
    await requirePagePermission(["attendance:view:team", "attendance:view:department", "attendance:view:all"]);
    const today = istDateKey(new Date());

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Team attendance</h1>
                <p className="text-sm text-muted-foreground">
                    Who is in, who is late and monthly totals, for the people you manage, lead or oversee.
                </p>
            </div>
            <TeamAttendance today={today} currentMonth={today.slice(0, 7)} />
        </div>
    );
}
