"use client";

import { ChevronLeftIcon, PencilIcon, Trash2Icon } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDeleteTimesheetEntry, useGetMyEntries } from "@/features/timesheets/hooks/use-timesheet";
import { formatPeriodRange, formatTimeDisplay, formatWorkHours } from "@/features/timesheets/utils/timesheet-format";
import type { TimesheetEntryView } from "@/server/services/timesheets";

type ViewDetailsStepProps = {
    periodId: string;
    onBack: () => void;
    onEdit: (entryId: string) => void;
    onSubmitStep: () => void;
};

/** Step 3: review entries for the period (newest date first). */
export function ViewDetailsStep({ periodId, onBack, onEdit, onSubmitStep }: ViewDetailsStepProps) {
    const [page, setPage] = useState(1);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const query = useGetMyEntries(periodId, page);
    const deleteMutation = useDeleteTimesheetEntry();
    const data = query.data;
    const canEdit = data?.sheet?.canEdit ?? false;

    const dayTotalMap = new Map((data?.dayTotals ?? []).map((row) => [row.actualDate, row.minutes]));

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <CardTitle>3. View details</CardTitle>
                        <CardDescription>
                            {data?.period
                                ? `${data.period.label} · ${formatPeriodRange(data.period.startDate, data.period.endDate)}`
                                : "Entries for this period"}
                        </CardDescription>
                    </div>
                    {data?.sheet?.status ? <StatusBadge status={data.sheet.status} /> : null}
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={onBack}>
                        <ChevronLeftIcon /> Back
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={onSubmitStep}>
                        Continue to submit
                    </Button>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.total === 0}
                    emptyTitle="No entries yet"
                    emptyDescription="Add daily progress for this period first."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Project</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>From</TableHead>
                                <TableHead>To</TableHead>
                                <TableHead>Work hours</TableHead>
                                <TableHead className="w-24" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.items.map((entry: TimesheetEntryView) => (
                                <TableRow key={entry.id}>
                                    <TableCell className="whitespace-normal">{entry.groupName ?? "—"}</TableCell>
                                    <TableCell className="tabular-nums">{entry.actualDate}</TableCell>
                                    <TableCell className="tabular-nums">{formatTimeDisplay(entry.fromTime)}</TableCell>
                                    <TableCell className="tabular-nums">{formatTimeDisplay(entry.toTime)}</TableCell>
                                    <TableCell className="tabular-nums">
                                        <div>{formatWorkHours(entry.workMinutes)}</div>
                                        <p className="text-xs text-muted-foreground">
                                            Day total: {formatWorkHours(dayTotalMap.get(entry.actualDate) ?? 0)}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        {canEdit ? (
                                            <div className="flex gap-1">
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    aria-label="Edit entry"
                                                    onClick={() => onEdit(entry.id)}
                                                >
                                                    <PencilIcon />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    aria-label="Delete entry"
                                                    onClick={() => setDeletingId(entry.id)}
                                                >
                                                    <Trash2Icon />
                                                </Button>
                                            </div>
                                        ) : null}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    {data && data.totalPages > 1 ? (
                        <CustomPagination
                            page={data.page}
                            totalPages={data.totalPages}
                            totalItems={data.total}
                            pageSize={data.pageSize}
                            onPageChange={setPage}
                        />
                    ) : null}
                    {data ? (
                        <p className="text-sm font-medium tabular-nums">
                            Period total: {formatWorkHours(data.totalMinutes)}
                        </p>
                    ) : null}
                </DataWrapper>
            </CardContent>

            <AlertDialog open={deletingId !== null} onOpenChange={(open) => !open && setDeletingId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This removes the daily progress line permanently.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep it</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                if (!deletingId) return;
                                deleteMutation.mutate(deletingId, { onSuccess: () => setDeletingId(null) });
                            }}
                        >
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}
