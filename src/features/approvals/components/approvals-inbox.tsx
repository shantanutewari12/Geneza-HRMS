"use client";

import Link from "next/link";
import { CheckIcon, InfoIcon, Loader2Icon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useDecideLeave, useGetLeavesForReview } from "@/features/leave/hooks/use-leave";
import { formatDays, formatLeavePeriod } from "@/features/leave/utils/leave-format";
import { useDecideTimesheet, useGetTimesheetsForReview } from "@/features/timesheets/hooks/use-timesheet";
import { formatMinutes } from "@/features/attendance/utils/attendance-rules";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { formatDate } from "@/lib/date";

type ApprovalsInboxProps = {
    canApproveLeave: boolean;
    canApproveTimesheet: boolean;
    canManageEmployees: boolean;
    canCorrectAttendance: boolean;
    counts: { leave: number; timesheet: number; profile: number; attendance: number };
    defaultTab?: "leave" | "timesheet" | "profile" | "attendance";
};

type LeaveTarget = { id: string; employeeName: string; summary: string; decision: "APPROVE" | "REJECT" };
type TimesheetTarget = { id: string; employeeName: string; summary: string; decision: "APPROVE" | "REJECT" };

export function ApprovalsInbox({
    canApproveLeave,
    canApproveTimesheet,
    canManageEmployees,
    canCorrectAttendance,
    counts,
    defaultTab,
}: ApprovalsInboxProps) {
    const initial =
        defaultTab ??
        (canApproveLeave ? "leave" : canApproveTimesheet ? "timesheet" : canManageEmployees ? "profile" : "attendance");
    const [tab, setTab] = useState(initial);
    const [leavePage, setLeavePage] = useState(1);
    const [timesheetPage, setTimesheetPage] = useState(1);
    const [leaveTarget, setLeaveTarget] = useState<LeaveTarget | null>(null);
    const [timesheetTarget, setTimesheetTarget] = useState<TimesheetTarget | null>(null);
    const [note, setNote] = useState("");
    const online = useOnlineStatus();

    const leaveQuery = useGetLeavesForReview({ status: "PENDING", page: leavePage });
    const timesheetQuery = useGetTimesheetsForReview({ status: "SUBMITTED", page: timesheetPage });
    const decideLeave = useDecideLeave();
    const decideTimesheet = useDecideTimesheet();

    const tabs = useMemo(() => {
        const items: { value: string; label: string; count: number; show: boolean }[] = [
            { value: "leave", label: "Leave", count: counts.leave, show: canApproveLeave },
            { value: "timesheet", label: "Timesheets", count: counts.timesheet, show: canApproveTimesheet },
            { value: "profile", label: "Profile changes", count: counts.profile, show: canManageEmployees },
            { value: "attendance", label: "Attendance", count: counts.attendance, show: canCorrectAttendance },
        ];
        return items.filter((item) => item.show);
    }, [canApproveLeave, canApproveTimesheet, canManageEmployees, canCorrectAttendance, counts]);

    return (
        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
            <TabsList>
                {tabs.map((item) => (
                    <TabsTrigger key={item.value} value={item.value}>
                        {item.label}
                        {item.count > 0 ? (
                            <span className="ml-1.5 rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums">
                                {item.count}
                            </span>
                        ) : null}
                    </TabsTrigger>
                ))}
            </TabsList>

            {canApproveLeave ? (
                <TabsContent value="leave">
                    <Card>
                        <CardContent className="space-y-4 pt-4">
                            {!online ? (
                                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                                    <InfoIcon className="size-4" /> Approvals need a live connection.
                                </p>
                            ) : null}
                            <DataWrapper
                                isLoading={leaveQuery.isLoading}
                                isError={leaveQuery.isError}
                                error={leaveQuery.error}
                                isEmpty={(leaveQuery.data?.items.length ?? 0) === 0}
                                emptyTitle="No pending leave"
                                emptyDescription="Nothing is waiting for your decision."
                                onRetry={() => void leaveQuery.refetch()}
                            >
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Employee</TableHead>
                                            <TableHead>Leave</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="w-28" />
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {leaveQuery.data?.items.map((item) => {
                                            const period = formatLeavePeriod(item);
                                            const summary = `${item.leaveTypeName}, ${formatDays(item.days)}, ${period}`;
                                            return (
                                                <TableRow key={item.id}>
                                                    <TableCell>
                                                        <p className="font-medium">{item.employeeName}</p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {item.employeeCode}
                                                        </p>
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="text-sm">{summary}</p>
                                                        {item.blockedReason ? (
                                                            <p className="text-xs text-amber-600">
                                                                {item.blockedReason}
                                                            </p>
                                                        ) : null}
                                                    </TableCell>
                                                    <TableCell>
                                                        <StatusBadge status={item.status} />
                                                    </TableCell>
                                                    <TableCell className="space-x-1 text-right">
                                                        {item.canDecide ? (
                                                            <>
                                                                <Button
                                                                    size="icon-sm"
                                                                    variant="ghost"
                                                                    disabled={!online || decideLeave.isPending}
                                                                    onClick={() =>
                                                                        setLeaveTarget({
                                                                            id: item.id,
                                                                            employeeName: item.employeeName,
                                                                            summary,
                                                                            decision: "APPROVE",
                                                                        })
                                                                    }
                                                                >
                                                                    <CheckIcon className="size-4" />
                                                                </Button>
                                                                <Button
                                                                    size="icon-sm"
                                                                    variant="ghost"
                                                                    disabled={!online || decideLeave.isPending}
                                                                    onClick={() => {
                                                                        setNote("");
                                                                        setLeaveTarget({
                                                                            id: item.id,
                                                                            employeeName: item.employeeName,
                                                                            summary,
                                                                            decision: "REJECT",
                                                                        });
                                                                    }}
                                                                >
                                                                    <XIcon className="size-4" />
                                                                </Button>
                                                            </>
                                                        ) : null}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                                <CustomPagination
                                    page={leavePage}
                                    totalPages={leaveQuery.data?.totalPages ?? 1}
                                    onPageChange={setLeavePage}
                                />
                            </DataWrapper>
                        </CardContent>
                    </Card>
                </TabsContent>
            ) : null}

            {canApproveTimesheet ? (
                <TabsContent value="timesheet">
                    <Card>
                        <CardContent className="space-y-4 pt-4">
                            <DataWrapper
                                isLoading={timesheetQuery.isLoading}
                                isError={timesheetQuery.isError}
                                error={timesheetQuery.error}
                                isEmpty={(timesheetQuery.data?.items.length ?? 0) === 0}
                                emptyTitle="No submitted timesheets"
                                emptyDescription="Nothing is waiting for your decision."
                                onRetry={() => void timesheetQuery.refetch()}
                            >
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Employee</TableHead>
                                            <TableHead>Period</TableHead>
                                            <TableHead>Minutes</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="w-28" />
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {timesheetQuery.data?.items.map((item) => {
                                            const summary = `${item.periodLabel} · ${formatMinutes(item.totalMinutes)}`;
                                            return (
                                                <TableRow key={item.id}>
                                                    <TableCell>
                                                        <p className="font-medium">{item.employeeName}</p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {item.employeeCode}
                                                        </p>
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="text-sm">{item.periodLabel}</p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {formatDate(item.periodStartDate)} –{" "}
                                                            {formatDate(item.periodEndDate)}
                                                        </p>
                                                    </TableCell>
                                                    <TableCell className="tabular-nums">
                                                        {formatMinutes(item.totalMinutes)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <StatusBadge status={item.status} />
                                                    </TableCell>
                                                    <TableCell className="space-x-1 text-right">
                                                        {item.canDecide ? (
                                                            <>
                                                                <Button
                                                                    size="icon-sm"
                                                                    variant="ghost"
                                                                    disabled={!online || decideTimesheet.isPending}
                                                                    onClick={() =>
                                                                        setTimesheetTarget({
                                                                            id: item.id,
                                                                            employeeName: item.employeeName,
                                                                            summary,
                                                                            decision: "APPROVE",
                                                                        })
                                                                    }
                                                                >
                                                                    <CheckIcon className="size-4" />
                                                                </Button>
                                                                <Button
                                                                    size="icon-sm"
                                                                    variant="ghost"
                                                                    disabled={!online || decideTimesheet.isPending}
                                                                    onClick={() => {
                                                                        setNote("");
                                                                        setTimesheetTarget({
                                                                            id: item.id,
                                                                            employeeName: item.employeeName,
                                                                            summary,
                                                                            decision: "REJECT",
                                                                        });
                                                                    }}
                                                                >
                                                                    <XIcon className="size-4" />
                                                                </Button>
                                                            </>
                                                        ) : null}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                                <CustomPagination
                                    page={timesheetPage}
                                    totalPages={timesheetQuery.data?.totalPages ?? 1}
                                    onPageChange={setTimesheetPage}
                                />
                            </DataWrapper>
                        </CardContent>
                    </Card>
                </TabsContent>
            ) : null}

            {canManageEmployees ? (
                <TabsContent value="profile">
                    <Card>
                        <CardContent className="space-y-3 pt-4">
                            <p className="text-sm text-muted-foreground">
                                {counts.profile} profile change request{counts.profile === 1 ? "" : "s"} waiting for HR
                                review.
                            </p>
                            <Button nativeButton={false} render={<Link href="/profile/requests/manage" />}>
                                Open profile change queue
                            </Button>
                        </CardContent>
                    </Card>
                </TabsContent>
            ) : null}

            {canCorrectAttendance ? (
                <TabsContent value="attendance">
                    <Card>
                        <CardContent className="space-y-3 pt-4">
                            <p className="text-sm text-muted-foreground">
                                {counts.attendance} correction or flagged punch item
                                {counts.attendance === 1 ? "" : "s"} need attention.
                            </p>
                            <Button nativeButton={false} render={<Link href="/attendance/manage" />}>
                                Open attendance admin
                            </Button>
                        </CardContent>
                    </Card>
                </TabsContent>
            ) : null}

            <Dialog open={leaveTarget !== null} onOpenChange={(open) => !open && setLeaveTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {leaveTarget?.decision === "APPROVE" ? "Approve leave" : "Reject leave"}
                        </DialogTitle>
                        <DialogDescription>
                            {leaveTarget?.employeeName}: {leaveTarget?.summary}
                        </DialogDescription>
                    </DialogHeader>
                    {leaveTarget?.decision === "REJECT" ? (
                        <Textarea
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Reason for rejection"
                            rows={3}
                        />
                    ) : null}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setLeaveTarget(null)}>
                            Cancel
                        </Button>
                        <Button
                            disabled={
                                decideLeave.isPending || (leaveTarget?.decision === "REJECT" && note.trim().length < 3)
                            }
                            onClick={() => {
                                if (!leaveTarget) return;
                                decideLeave.mutate(
                                    {
                                        requestId: leaveTarget.id,
                                        decision: leaveTarget.decision,
                                        note: leaveTarget.decision === "REJECT" ? note : null,
                                    },
                                    { onSuccess: () => setLeaveTarget(null) },
                                );
                            }}
                        >
                            {decideLeave.isPending ? <Loader2Icon className="size-4 animate-spin" /> : null}
                            Confirm
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={timesheetTarget !== null} onOpenChange={(open) => !open && setTimesheetTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {timesheetTarget?.decision === "APPROVE" ? "Approve timesheet" : "Reject timesheet"}
                        </DialogTitle>
                        <DialogDescription>
                            {timesheetTarget?.employeeName}: {timesheetTarget?.summary}
                        </DialogDescription>
                    </DialogHeader>
                    {timesheetTarget?.decision === "REJECT" ? (
                        <Textarea
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Reason for rejection"
                            rows={3}
                        />
                    ) : null}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setTimesheetTarget(null)}>
                            Cancel
                        </Button>
                        <Button
                            disabled={
                                decideTimesheet.isPending ||
                                (timesheetTarget?.decision === "REJECT" && note.trim().length < 3)
                            }
                            onClick={() => {
                                if (!timesheetTarget) return;
                                decideTimesheet.mutate(
                                    {
                                        timesheetId: timesheetTarget.id,
                                        decision: timesheetTarget.decision,
                                        note: timesheetTarget.decision === "REJECT" ? note : null,
                                    },
                                    { onSuccess: () => setTimesheetTarget(null) },
                                );
                            }}
                        >
                            {decideTimesheet.isPending ? <Loader2Icon className="size-4 animate-spin" /> : null}
                            Confirm
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Tabs>
    );
}
