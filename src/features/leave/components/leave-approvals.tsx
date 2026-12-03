"use client";

import { CheckIcon, InfoIcon, Loader2Icon, SearchIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Badge } from "@/components/ui/badge";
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
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { LEAVE_STATUS_LABELS, LEAVE_STATUSES, type LeaveStatus } from "@/features/leave/constants";
import { useDecideLeave, useGetLeavesForReview } from "@/features/leave/hooks/use-leave";
import { formatDays, formatLeavePeriod } from "@/features/leave/utils/leave-format";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { formatDate } from "@/lib/date";

const ALL = "all";

type Target = { id: string; employeeName: string; summary: string; decision: "APPROVE" | "REJECT" };

/** Leave requests from the people the signed-in user approves for. */
export function LeaveApprovals() {
    const [status, setStatus] = useState<string>("PENDING");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [target, setTarget] = useState<Target | null>(null);
    const query = useGetLeavesForReview({
        status: status === ALL ? undefined : (status as LeaveStatus),
        search: search.trim() || undefined,
        page,
    });
    const data = query.data;

    const statusItems = [
        { value: ALL, label: "All requests" },
        ...LEAVE_STATUSES.map((value) => ({ value, label: LEAVE_STATUS_LABELS[value] })),
    ];

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative sm:max-w-xs sm:flex-1">
                        <SearchIcon
                            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden
                        />
                        <Input
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPage(1);
                            }}
                            placeholder="Search by name or code"
                            aria-label="Search requests"
                            className="pl-8"
                        />
                    </div>
                    <Select
                        value={status}
                        items={statusItems}
                        onValueChange={(value) => {
                            setStatus(value ?? ALL);
                            setPage(1);
                        }}
                    >
                        <SelectTrigger className="w-full sm:w-44" aria-label="Filter by status">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {statusItems.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                    {item.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle="Nothing to review"
                    emptyDescription={status === "PENDING" ? "There are no leave requests waiting for you." : undefined}
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Employee</TableHead>
                                <TableHead>Leave</TableHead>
                                <TableHead className="hidden md:table-cell">Reason</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-28" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.items.map((item) => {
                                const period = formatLeavePeriod(item);
                                const summary = `${item.leaveTypeName}, ${formatDays(item.days)}, ${period}`;
                                return (
                                    <TableRow key={item.id}>
                                        <TableCell>
                                            <p className="font-medium">{item.employeeName}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {item.employeeCode}
                                                {item.departmentName ? ` · ${item.departmentName}` : ""}
                                            </p>
                                        </TableCell>
                                        <TableCell className="whitespace-normal">
                                            <p className="font-medium">
                                                {item.leaveTypeName}
                                                <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                                                    {formatDays(item.days)}
                                                </span>
                                            </p>
                                            <p className="text-xs text-muted-foreground tabular-nums">{period}</p>
                                            <p className="mt-1 text-xs wrap-break-word text-muted-foreground md:hidden">
                                                {item.reason}
                                            </p>
                                            {item.blockedReason ? (
                                                <p className="mt-1 flex items-start gap-1 text-xs text-amber-700 dark:text-amber-400">
                                                    <InfoIcon className="mt-0.5 size-3 shrink-0" aria-hidden />
                                                    {item.blockedReason}
                                                </p>
                                            ) : null}
                                        </TableCell>
                                        <TableCell className="hidden max-w-72 whitespace-normal md:table-cell">
                                            <p className="wrap-break-word">{item.reason}</p>
                                            {item.decisionNote ? (
                                                <p className="text-xs wrap-break-word text-muted-foreground">
                                                    {item.decidedByName ? `${item.decidedByName}: ` : ""}
                                                    {item.decisionNote}
                                                </p>
                                            ) : null}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col items-start gap-1">
                                                <StatusBadge status={item.status} />
                                                {item.recordedByHr ? (
                                                    <Badge variant="outline">Added by HR</Badge>
                                                ) : null}
                                                {item.decidedAt ? (
                                                    <span className="text-xs text-muted-foreground">
                                                        {formatDate(item.decidedAt)}
                                                    </span>
                                                ) : null}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            {item.canDecide ? (
                                                <div className="flex justify-end gap-1">
                                                    <Button
                                                        size="icon-sm"
                                                        variant="outline"
                                                        aria-label={`Approve ${item.employeeName}'s leave`}
                                                        title="Approve"
                                                        onClick={() =>
                                                            setTarget({
                                                                id: item.id,
                                                                employeeName: item.employeeName,
                                                                summary,
                                                                decision: "APPROVE",
                                                            })
                                                        }
                                                    >
                                                        <CheckIcon />
                                                    </Button>
                                                    <Button
                                                        size="icon-sm"
                                                        variant="outline"
                                                        aria-label={`Reject ${item.employeeName}'s leave`}
                                                        title="Reject"
                                                        onClick={() =>
                                                            setTarget({
                                                                id: item.id,
                                                                employeeName: item.employeeName,
                                                                summary,
                                                                decision: "REJECT",
                                                            })
                                                        }
                                                    >
                                                        <XIcon />
                                                    </Button>
                                                </div>
                                            ) : null}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                    {data && data.totalPages > 1 ? (
                        <CustomPagination
                            page={page}
                            totalPages={data.totalPages}
                            totalItems={data.total}
                            pageSize={10}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>

            <Dialog open={target !== null} onOpenChange={(next) => !next && setTarget(null)}>
                <DialogContent>
                    {target ? <DecisionForm key={target.id} target={target} onClose={() => setTarget(null)} /> : null}
                </DialogContent>
            </Dialog>
        </Card>
    );
}

function DecisionForm({ target, onClose }: { target: Target; onClose: () => void }) {
    const decide = useDecideLeave();
    const online = useOnlineStatus();
    const [note, setNote] = useState("");
    const [error, setError] = useState<string | null>(null);
    const approving = target.decision === "APPROVE";

    function submit(event: React.FormEvent) {
        event.preventDefault();
        if (!approving && note.trim().length < 3) {
            setError("Say why the request is being rejected.");
            return;
        }
        decide.mutate(
            { requestId: target.id, decision: target.decision, note: note.trim() || null },
            { onSuccess: onClose },
        );
    }

    return (
        <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
                <DialogTitle>{approving ? "Approve leave" : "Reject leave"}</DialogTitle>
                <DialogDescription>
                    {target.employeeName}: {target.summary}.{" "}
                    {approving ? "The days are taken from their balance." : "They will see your reason."}
                </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
                <label htmlFor="decision-note" className="text-sm font-medium">
                    {approving ? "Note (optional)" : "Reason"}
                </label>
                <Textarea
                    id="decision-note"
                    value={note}
                    onChange={(event) => {
                        setNote(event.target.value);
                        setError(null);
                    }}
                    aria-invalid={error !== null}
                />
                {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>
            {online ? null : (
                <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
                    You are offline. Decisions are not saved for later, so connect to continue.
                </p>
            )}
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={decide.isPending}>
                    Cancel
                </Button>
                <Button
                    type="submit"
                    variant={approving ? "default" : "destructive"}
                    disabled={decide.isPending || !online}
                >
                    {decide.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    {approving ? "Approve" : "Reject"}
                </Button>
            </DialogFooter>
        </form>
    );
}
