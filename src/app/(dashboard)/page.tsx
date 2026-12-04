import { DatabaseIcon, ServerIcon } from "lucide-react";
import { DataCard } from "@/components/layout/data-card";
import { AnnouncementSnapshot } from "@/features/announcements/components/announcement-snapshot";
import { PunchCard } from "@/features/attendance/components/punch-card";
import { LeaveSnapshot } from "@/features/leave/components/leave-snapshot";
import { PayrollSnapshot } from "@/features/payroll/components/payroll-snapshot";
import { TimesheetSnapshot } from "@/features/timesheets/components/timesheet-snapshot";
import { requireActor } from "@/server/access-control/guards";
import { getDatabaseHealth } from "@/server/database/health-probe";

// Always evaluated at request time: depends on the signed-in user.
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
    const actor = await requireActor();
    // System health is operational information: only users who can configure the system see it.
    const database = actor.permissions.has("system:configure") ? await getDatabaseHealth() : null;

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
                <p className="text-sm text-muted-foreground">
                    Modules appear in the navigation as they are built. Your dashboard will show your own widgets here.
                </p>
            </div>
            {actor.employeeId ? (
                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
                    <PunchCard name={actor.name} />
                    <div className="grid gap-4">
                        <LeaveSnapshot />
                        <TimesheetSnapshot />
                        <PayrollSnapshot />
                        <AnnouncementSnapshot />
                    </div>
                </div>
            ) : null}
            {database ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <DataCard
                        title="Database"
                        icon={DatabaseIcon}
                        value={database.status === "up" ? "Connected" : "Unreachable"}
                        description={
                            database.status === "up" ? `${database.latencyMs} ms round trip` : "Check DATABASE_URL"
                        }
                    />
                    <DataCard
                        title="Application"
                        icon={ServerIcon}
                        value="Running"
                        description={`Node ${process.version}`}
                    />
                </div>
            ) : null}
        </div>
    );
}
