import type { Metadata } from "next";
import { AttendanceAdmin } from "@/features/attendance/components/attendance-admin";
import { istDateKey } from "@/features/attendance/utils/ist";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Attendance admin" };
export const dynamic = "force-dynamic";

export default async function AttendanceAdminPage() {
    const actor = await requirePagePermission(["attendance:correct", "calendar:manage"]);
    const today = istDateKey(new Date());

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Attendance admin</h1>
                <p className="text-sm text-muted-foreground">
                    Review correction requests and suspicious punches, and keep the holiday calendar up to date.
                </p>
            </div>
            <AttendanceAdmin
                canCorrect={actor.permissions.has("attendance:correct")}
                canManageHolidays={actor.permissions.has("calendar:manage")}
                currentYear={Number(today.slice(0, 4))}
            />
        </div>
    );
}
