import type { Metadata } from "next";
import { TimesheetManage } from "@/features/timesheets/components/timesheet-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Timesheet admin" };
export const dynamic = "force-dynamic";

export default async function TimesheetManagePage() {
    await requirePagePermission("timesheet:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Timesheet admin</h1>
                <p className="text-sm text-muted-foreground">Open and close periods, and manage timesheet groups.</p>
            </div>
            <TimesheetManage />
        </div>
    );
}
