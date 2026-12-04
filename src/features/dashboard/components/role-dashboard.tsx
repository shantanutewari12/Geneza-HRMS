import Link from "next/link";
import {
    Building2Icon,
    CalendarCheckIcon,
    ClipboardCheckIcon,
    ClipboardListIcon,
    DatabaseIcon,
    HistoryIcon,
    MegaphoneIcon,
    ServerIcon,
    TreePalmIcon,
    UsersIcon,
    UsersRoundIcon,
    WalletIcon,
} from "lucide-react";
import { DataCard } from "@/components/layout/data-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmployeeGlance } from "@/features/dashboard/components/employee-glance";
import { formatDate } from "@/lib/date";
import type { DashboardOverview } from "@/server/services/dashboard";

type RoleDashboardProps = {
    overview: DashboardOverview;
    actorName: string;
    hasEmployee: boolean;
};

function QueueLink({ href, label, count }: { href: string; label: string; count: number }) {
    return (
        <Button variant="outline" size="sm" nativeButton={false} render={<Link href={href} />}>
            {label}
            {count > 0 ? <span className="ml-2 text-muted-foreground tabular-nums">({count})</span> : null}
        </Button>
    );
}

export function RoleDashboard({ overview, actorName, hasEmployee }: RoleDashboardProps) {
    const { employee, team, hr, payroll, system, queues } = overview;
    const showQueues =
        queues.leaveApprovals + queues.timesheetApprovals + queues.profileChanges + queues.attendanceFlags > 0 ||
        team.enabled ||
        hr.enabled;

    return (
        <div className="space-y-6">
            {hasEmployee ? <EmployeeGlance overview={employee} actorName={actorName} /> : null}

            {!hasEmployee ? (
                <div className="px-6 md:px-10">
                    <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
                    <p className="text-sm text-muted-foreground">
                        Role-aware overview for your day: approvals and the numbers you need.
                    </p>
                </div>
            ) : null}

            {showQueues ? (
                <div className="mx-auto max-w-[1160px] px-6 md:px-10">
                    <Card size="sm">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base">Action queues</CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-wrap gap-2">
                            {team.enabled || queues.leaveApprovals > 0 ? (
                                <QueueLink
                                    href="/approvals"
                                    label="Approvals inbox"
                                    count={queues.leaveApprovals + queues.timesheetApprovals}
                                />
                            ) : null}
                            {queues.leaveApprovals > 0 ? (
                                <QueueLink href="/leave/team" label="Leave approvals" count={queues.leaveApprovals} />
                            ) : null}
                            {queues.timesheetApprovals > 0 ? (
                                <QueueLink
                                    href="/approvals?tab=timesheet"
                                    label="Timesheet approvals"
                                    count={queues.timesheetApprovals}
                                />
                            ) : null}
                            {hr.enabled ? (
                                <QueueLink
                                    href="/profile/requests/manage"
                                    label="Profile changes"
                                    count={queues.profileChanges}
                                />
                            ) : null}
                            {hr.enabled ? (
                                <QueueLink
                                    href="/attendance/manage"
                                    label="Attendance review"
                                    count={queues.attendanceFlags}
                                />
                            ) : null}
                            {team.enabled ? (
                                <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/team" />}>
                                    Team overview
                                </Button>
                            ) : null}
                        </CardContent>
                    </Card>
                </div>
            ) : null}

            {team.enabled ? (
                <section className="mx-auto max-w-[1160px] space-y-3 px-6 md:px-10">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-medium tracking-tight text-muted-foreground">Team</h2>
                        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/team" />}>
                            Open team
                        </Button>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard title="Team members" value={team.memberCount} icon={UsersRoundIcon} />
                        <DataCard
                            title="Pending leave"
                            value={team.pendingLeaveApprovals}
                            icon={TreePalmIcon}
                            description="Waiting for your decision"
                        />
                        <DataCard
                            title="Pending timesheets"
                            value={team.pendingTimesheetApprovals}
                            icon={ClipboardListIcon}
                        />
                        <DataCard
                            title="Open / missing sheets"
                            value={team.openTimesheetWorkload}
                            icon={ClipboardCheckIcon}
                            description="Across open periods"
                        />
                    </div>
                    {team.todayAttendance ? (
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <DataCard
                                title="Present today"
                                value={team.todayAttendance.present}
                                icon={CalendarCheckIcon}
                            />
                            <DataCard title="Absent today" value={team.todayAttendance.absent} />
                            <DataCard title="On leave today" value={team.todayAttendance.onLeave} />
                            <DataCard title="Late today" value={team.todayAttendance.late} />
                        </div>
                    ) : null}
                    {team.upcomingTeamLeaves.length > 0 ? (
                        <Card size="sm">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base">Upcoming team leave</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                {team.upcomingTeamLeaves.map((leave) => (
                                    <div
                                        key={`${leave.employeeName}-${leave.startDate}`}
                                        className="flex items-center justify-between gap-3 text-sm"
                                    >
                                        <span className="font-medium">{leave.employeeName}</span>
                                        <span className="text-muted-foreground">
                                            {formatDate(leave.startDate)}
                                            {leave.endDate !== leave.startDate ? ` – ${formatDate(leave.endDate)}` : ""}
                                        </span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    ) : null}
                </section>
            ) : null}

            {hr.enabled ? (
                <section className="mx-auto max-w-[1160px] space-y-3 px-6 md:px-10">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-medium tracking-tight text-muted-foreground">HR overview</h2>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/employees" />}>
                                Employees
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                nativeButton={false}
                                render={<Link href="/announcements/manage" />}
                            >
                                Announcements
                            </Button>
                        </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard title="Employees" value={hr.totalEmployees} icon={UsersIcon} />
                        <DataCard title="Active" value={hr.activeEmployees} />
                        <DataCard title="New joiners (30d)" value={hr.newJoiners30d} />
                        <DataCard title="Onboarding incomplete" value={hr.onboardingIncomplete} />
                        <DataCard title="Profile change requests" value={hr.pendingProfileChanges} />
                        <DataCard title="Leave pending (all)" value={hr.leavePendingAll} />
                        <DataCard title="Corrections / flags" value={hr.pendingCorrections + hr.flaggedPunches} />
                        <DataCard title="Unread announcements" value={hr.unreadAnnouncements} icon={MegaphoneIcon} />
                        <DataCard title="Open helpdesk" value={hr.openHelpdeskTickets} />
                        <DataCard title="Open offboarding" value={hr.openOffboardingCases} />
                    </div>
                    {hr.attendanceToday ? (
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <DataCard title="Company present" value={hr.attendanceToday.present} />
                            <DataCard title="Company absent" value={hr.attendanceToday.absent} />
                            <DataCard title="Company on leave" value={hr.attendanceToday.onLeave} />
                            <DataCard title="Company late" value={hr.attendanceToday.late} />
                        </div>
                    ) : null}
                </section>
            ) : null}

            {payroll.enabled ? (
                <section className="mx-auto max-w-[1160px] space-y-3 px-6 md:px-10">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-medium tracking-tight text-muted-foreground">Payroll</h2>
                        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/payroll/manage" />}>
                            Manage payroll
                        </Button>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard title="Open periods" value={payroll.openPeriods} icon={WalletIcon} />
                        <DataCard title="Closed periods" value={payroll.closedPeriods} />
                        <DataCard title="Draft payslips" value={payroll.draftPayslips} />
                        <DataCard title="Published (open)" value={payroll.publishedPayslips} />
                    </div>
                    {payroll.openPeriodLabels.length > 0 ? (
                        <p className="text-sm text-muted-foreground">Open: {payroll.openPeriodLabels.join(", ")}</p>
                    ) : null}
                </section>
            ) : null}

            {system.enabled ? (
                <section className="mx-auto max-w-[1160px] space-y-3 px-6 md:px-10">
                    <h2 className="text-sm font-medium tracking-tight text-muted-foreground">System</h2>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard
                            title="Database"
                            icon={DatabaseIcon}
                            value={system.databaseStatus === "up" ? "Connected" : "Unreachable"}
                            description={
                                system.databaseStatus === "up" && system.databaseLatencyMs != null
                                    ? `${system.databaseLatencyMs} ms round trip`
                                    : "Check DATABASE_URL"
                            }
                        />
                        <DataCard
                            title="Application"
                            icon={ServerIcon}
                            value="Running"
                            description={`Node ${process.version}`}
                        />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {system.shortcuts.map((shortcut) => (
                            <Button
                                key={shortcut.href}
                                variant="outline"
                                size="sm"
                                nativeButton={false}
                                render={<Link href={shortcut.href} />}
                            >
                                {shortcut.href.includes("users") ? (
                                    <UsersIcon className="size-4" />
                                ) : shortcut.href.includes("organization") ? (
                                    <Building2Icon className="size-4" />
                                ) : (
                                    <HistoryIcon className="size-4" />
                                )}
                                {shortcut.title}
                            </Button>
                        ))}
                    </div>
                </section>
            ) : null}

            {!hasEmployee && !team.enabled && !hr.enabled && !payroll.enabled && !system.enabled ? (
                <Card className="mx-auto max-w-[1160px]">
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                        No widgets for your current roles yet. Ask HR to link an employee record if you need
                        self-service.
                    </CardContent>
                </Card>
            ) : null}
        </div>
    );
}
