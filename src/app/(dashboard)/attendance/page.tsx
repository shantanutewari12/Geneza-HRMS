import type { Metadata } from "next";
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
                    View your monthly attendance, check your summary and track any correction requests.
                </p>
            </div>
            {actor.employeeId ? (
                <>
                    <AttendanceCalendar initialMonth={today.slice(0, 7)} today={today} />
                    <MyCorrections />
                </>
            ) : (
                <p className="rounded-lg border p-6 text-sm text-muted-foreground">
                    Your account is not linked to an employee record, so there is no attendance to show. Ask HR to link
                    it.
                </p>
            )}
        </div>
    );
}
