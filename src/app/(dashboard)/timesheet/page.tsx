import type { Metadata } from "next";
import { Suspense } from "react";
import { TimesheetFlow } from "@/features/timesheets/components/timesheet-flow";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Timesheet" };
export const dynamic = "force-dynamic";

export default async function TimesheetPage() {
    const actor = await requirePagePermission("timesheet:view:self");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Timesheet</h1>
                <p className="text-sm text-muted-foreground">
                    Choose a period, log daily progress, review entries, and submit.
                </p>
            </div>
            {actor.employeeId ? (
                <Suspense fallback={<p className="text-sm text-muted-foreground">Loading timesheet…</p>}>
                    <TimesheetFlow />
                </Suspense>
            ) : (
                <p className="rounded-lg border p-6 text-sm text-muted-foreground">
                    Your account is not linked to an employee record, so there is no timesheet to show. Ask HR to link
                    it.
                </p>
            )}
        </div>
    );
}
