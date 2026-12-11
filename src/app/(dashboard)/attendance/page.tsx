import type { Metadata } from "next";
import { Suspense } from "react";
import { AttendanceHub } from "@/features/attendance/components/attendance-hub";
import { istDateKey } from "@/features/attendance/utils/ist";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Attendance" };
export const dynamic = "force-dynamic";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
    const actor = await requirePagePermission([
        "attendance:view:self",
        "attendance:view:team",
        "attendance:view:department",
        "attendance:view:all",
        "attendance:punch",
    ]);
    const today = istDateKey(new Date());
    const params = await searchParams;
    const showMine = actor.permissions.has("attendance:view:self");
    const defaultTab = params.tab === "report" ? "report" : showMine ? "mine" : "report";

    return (
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading attendance…</p>}>
            <AttendanceHub
                today={today}
                currentMonth={today.slice(0, 7)}
                hasEmployeeRecord={Boolean(actor.employeeId)}
                showMine={showMine}
                defaultTab={defaultTab}
            />
        </Suspense>
    );
}
