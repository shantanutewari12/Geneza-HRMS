import type { Metadata } from "next";
import { PunchCard } from "@/features/attendance/components/punch-card";
import { AttendanceCalendar } from "@/features/attendance/components/attendance-calendar";
import { MyCorrections } from "@/features/attendance/components/my-corrections";
import { istDateKey } from "@/features/attendance/utils/ist";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "My attendance" };
export const dynamic = "force-dynamic";

export default async function MyAttendancePage() {
    const actor = await requirePagePermission("attendance:view:self");
    const today = istDateKey(new Date());

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">My attendance</h1>
                <p className="text-sm text-muted-foreground">
                    Clock in and out, review your month and ask HR to fix a missed punch. Signing in never marks you
                    present.
                </p>
            </div>
            {actor.employeeId ? (
                <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[24rem_minmax(0,1fr)]">
                    <div className="w-full max-w-xl min-w-0 space-y-4 2xl:max-w-none">
                        <PunchCard name={actor.name} />
                        <MyCorrections />
                    </div>
                    <div className="min-w-0">
                        <AttendanceCalendar initialMonth={today.slice(0, 7)} today={today} />
                    </div>
                </div>
            ) : (
                <p className="rounded-lg border p-6 text-sm text-muted-foreground">
                    Your account is not linked to an employee record, so there is no attendance to show. Ask HR to link
                    it.
                </p>
            )}
        </div>
    );
}
