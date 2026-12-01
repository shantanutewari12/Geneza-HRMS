import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AttendanceCalendar } from "@/features/attendance/components/attendance-calendar";
import { istDateKey } from "@/features/attendance/utils/ist";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Employee attendance" };
export const dynamic = "force-dynamic";

export default async function EmployeeAttendancePage({ params }: { params: Promise<{ id: string }> }) {
    await requirePagePermission(["attendance:view:team", "attendance:view:department", "attendance:view:all"]);
    const parsed = z.uuid().safeParse((await params).id);
    // Whether the caller may see this person is decided by the server action, not here.
    if (!parsed.success) notFound();
    const today = istDateKey(new Date());

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Employee attendance</h1>
                <p className="text-sm text-muted-foreground">Monthly calendar and punches.</p>
            </div>
            <AttendanceCalendar initialMonth={today.slice(0, 7)} today={today} employeeId={parsed.data} />
        </div>
    );
}
