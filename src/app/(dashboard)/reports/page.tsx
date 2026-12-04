import type { Metadata } from "next";
import { ReportsHub } from "@/features/reports/components/reports-hub";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

const REPORT_PERMS = [
    "report:view:team",
    "report:view:department",
    "report:view:all",
    "report:view:payroll",
    "employee:view:all",
    "employee:view:department",
] as const;

export default async function ReportsPage() {
    const actor = await requirePagePermission(REPORT_PERMS);
    const canViewReports = (["report:view:team", "report:view:department", "report:view:all"] as const).some((p) =>
        actor.permissions.has(p),
    );
    const canViewDistribution =
        actor.permissions.has("report:view:department") ||
        actor.permissions.has("report:view:all") ||
        actor.permissions.has("employee:view:all") ||
        actor.permissions.has("employee:view:department");
    const canViewPayroll = actor.permissions.has("report:view:payroll");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Reports</h1>
                <p className="text-sm text-muted-foreground">
                    Attendance, leave, timesheets, headcount and payroll summaries for your scope.
                </p>
            </div>
            <ReportsHub
                canViewReports={canViewReports}
                canViewDistribution={canViewDistribution}
                canViewPayroll={canViewPayroll}
            />
        </div>
    );
}
