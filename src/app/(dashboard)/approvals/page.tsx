import type { Metadata } from "next";
import { ApprovalsInbox } from "@/features/approvals/components/approvals-inbox";
import { requirePagePermission } from "@/server/access-control/guards";
import { getApprovalQueueSummary } from "@/server/services/dashboard";

export const metadata: Metadata = { title: "Approvals" };
export const dynamic = "force-dynamic";

const APPROVAL_PERMS = [
    "leave:approve:delegated",
    "leave:approve:team",
    "leave:approve:department",
    "leave:approve:all",
    "timesheet:approve:delegated",
    "timesheet:approve:team",
    "timesheet:approve:department",
    "timesheet:approve:all",
    "employee:manage",
    "attendance:correct",
] as const;

type PageProps = { searchParams: Promise<{ tab?: string }> };

export default async function ApprovalsPage({ searchParams }: PageProps) {
    const actor = await requirePagePermission(APPROVAL_PERMS);
    const summary = await getApprovalQueueSummary({ actor });
    const params = await searchParams;
    const tab =
        params.tab === "timesheet" || params.tab === "profile" || params.tab === "attendance" || params.tab === "leave"
            ? params.tab
            : undefined;

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Approvals</h1>
                <p className="text-sm text-muted-foreground">
                    One inbox for leave, timesheets, and the HR queues you are responsible for.
                </p>
            </div>
            <ApprovalsInbox
                canApproveLeave={summary.canApproveLeave}
                canApproveTimesheet={summary.canApproveTimesheet}
                canManageEmployees={summary.canManageEmployees}
                canCorrectAttendance={summary.canCorrectAttendance}
                counts={{
                    leave: summary.leave,
                    timesheet: summary.timesheet,
                    profile: summary.profile,
                    attendance: summary.attendance,
                }}
                defaultTab={tab}
            />
        </div>
    );
}
