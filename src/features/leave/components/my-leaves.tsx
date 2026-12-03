"use client";

import { BanIcon, CheckCircle2Icon, ClockIcon, PlaneIcon, XCircleIcon, XIcon, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApplyLeaveDialog } from "@/features/leave/components/apply-leave-dialog";
import { LEAVE_STATUS_LABELS, type LeaveStatus } from "@/features/leave/constants";
import { useCancelLeave, useGetMyLeaves } from "@/features/leave/hooks/use-leave";
import { formatDays, formatLeavePeriod } from "@/features/leave/utils/leave-format";
import { formatDate } from "@/lib/date";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 6;

type Filter = "ALL" | LeaveStatus;
const FILTERS: readonly Filter[] = ["ALL", "PENDING", "APPROVED", "REJECTED", "CANCELLED"];

const STATUS_VISUAL: Record<LeaveStatus, { icon: LucideIcon; tile: string }> = {
    PENDING: { icon: ClockIcon, tile: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
    APPROVED: { icon: CheckCircle2Icon, tile: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    REJECTED: { icon: XCircleIcon, tile: "bg-destructive/10 text-destructive" },
    CANCELLED: { icon: BanIcon, tile: "bg-muted text-muted-foreground" },
};

type MyLeavesProps = {
    /** Today's IST day, from the server: approved leave can be cancelled by its owner only before it starts. */
    today: string;
};

/** The signed-in employee's leave history, with a way to apply and to cancel what has not started. */
export function MyLeaves({ today }: MyLeavesProps) {
    const [page, setPage] = useState(1);
    const [filter, setFilter] = useState<Filter>("ALL");
    const [applying, setApplying] = useState(false);
    const [cancelling, setCancelling] = useState<{ id: string; period: string } | null>(null);
    const query = useGetMyLeaves(page, filter === "ALL" ? undefined : filter);
    const cancel = useCancelLeave();
    const data = query.data;

    return (
        <Card>
            <CardHeader>
                <CardTitle>My leave requests</CardTitle>
                <CardDescription>Your applications and what happened to them.</CardDescription>
                <CardAction>
                    <Button size="sm" onClick={() => setApplying(true)}>
                        <PlaneIcon /> Apply for leave
                    </Button>
                </CardAction>
            </CardHeader>
            <CardContent className="@container space-y-4">
                <Tabs
                    value={filter}
                    onValueChange={(value) => {
                        setFilter(value as Filter);
                        setPage(1);
                    }}
                >
                    <TabsList className="w-full sm:w-fit">
                        {FILTERS.map((value) => (
                            <TabsTrigger key={value} value={value} className="sm:px-3">
                                {value === "ALL" ? "All" : LEAVE_STATUS_LABELS[value]}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle={
                        filter === "ALL"
                            ? "No leave requests"
                            : `No ${LEAVE_STATUS_LABELS[filter].toLowerCase()} requests`
                    }
                    emptyDescription="Leave you apply for shows up here."
                    onRetry={() => void query.refetch()}
                >
                    <ul className="grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-3">
                        {data?.items.map((item) => {
                            const { icon: Icon, tile } = STATUS_VISUAL[item.status];
                            const period = formatLeavePeriod(item);
                            const canCancel =
                                item.status === "PENDING" || (item.status === "APPROVED" && item.startDate > today);
                            return (
                                <li key={item.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <span
                                            className={cn(
                                                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                                                tile,
                                            )}
                                        >
                                            <Icon className="size-4" aria-hidden />
                                        </span>
                                        <div className="flex flex-wrap items-center justify-end gap-1">
                                            {item.recordedByHr ? <Badge variant="outline">Added by HR</Badge> : null}
                                            <StatusBadge status={item.status} />
                                            {canCancel ? (
                                                <Button
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    aria-label="Cancel leave"
                                                    title="Cancel leave"
                                                    disabled={cancel.isPending}
                                                    onClick={() => setCancelling({ id: item.id, period })}
                                                >
                                                    <XIcon />
                                                </Button>
                                            ) : null}
                                        </div>
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <p className="font-medium">
                                            {item.leaveTypeName}
                                            <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                                                {formatDays(item.days)}
                                            </span>
                                        </p>
                                        <p className="text-sm text-muted-foreground tabular-nums">{period}</p>
                                        <p className="text-sm wrap-break-word">{item.reason}</p>
                                    </div>
                                    {item.decisionNote || (item.decidedAt && item.status !== "CANCELLED") ? (
                                        <div className="space-y-1">
                                            {item.decisionNote ? (
                                                <p className="rounded-md bg-muted/50 px-2 py-1 text-xs wrap-break-word text-muted-foreground">
                                                    <span className="font-medium text-foreground">
                                                        {item.decidedByName ?? "Approver"}:
                                                    </span>{" "}
                                                    {item.decisionNote}
                                                </p>
                                            ) : null}
                                            {item.decidedAt && item.status !== "CANCELLED" ? (
                                                <p className="text-xs text-muted-foreground">
                                                    {item.status === "REJECTED" ? "Rejected" : "Approved"} on{" "}
                                                    {formatDate(item.decidedAt)}
                                                </p>
                                            ) : null}
                                        </div>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ul>
                    {data && data.totalPages > 1 ? (
                        <CustomPagination
                            page={page}
                            totalPages={data.totalPages}
                            totalItems={data.total}
                            pageSize={PAGE_SIZE}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>

            <ApplyLeaveDialog open={applying} onClose={() => setApplying(false)} />
            <AlertDialog open={cancelling !== null} onOpenChange={(next) => !next && setCancelling(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Cancel this leave?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {cancelling?.period} will be cancelled and the days go back to your balance.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep it</AlertDialogCancel>
                        <AlertDialogAction
                            variant="destructive"
                            onClick={() => {
                                if (cancelling) cancel.mutate(cancelling.id);
                                setCancelling(null);
                            }}
                        >
                            Cancel leave
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}
