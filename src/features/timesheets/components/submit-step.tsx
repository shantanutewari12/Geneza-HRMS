"use client";

import { ChevronLeftIcon, Loader2Icon } from "lucide-react";
import { useMemo, useState } from "react";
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
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGetMyEntries, useGetOpenPeriods, useSubmitTimesheet } from "@/features/timesheets/hooks/use-timesheet";
import { formatPeriodRange, formatTimeDisplay, formatWorkHours } from "@/features/timesheets/utils/timesheet-format";
import type { PeriodView, TimesheetEntryView } from "@/server/services/timesheets";

type SubmitStepProps = {
    periodId: string;
    onBack: () => void;
};

/** Step 4: review read-only entries and submit the period timesheet. */
export function SubmitStep({ periodId, onBack }: SubmitStepProps) {
    const [page, setPage] = useState(1);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [selectedPeriodId, setSelectedPeriodId] = useState(periodId);
    const periodsQuery = useGetOpenPeriods();
    const query = useGetMyEntries(selectedPeriodId, page);
    const submitMutation = useSubmitTimesheet();
    const data = query.data;
    const period = data?.period ?? periodsQuery.data?.find((item: PeriodView) => item.id === selectedPeriodId);

    const canSubmit = useMemo(() => {
        if (!data?.sheet) return (data?.total ?? 0) > 0;
        return Boolean(data.sheet.canSubmit) && data.total > 0;
    }, [data]);

    const alreadySubmitted = data?.sheet?.status === "SUBMITTED" || data?.sheet?.status === "APPROVED";

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <CardTitle>4. Submit</CardTitle>
                        <CardDescription>Confirm the period entries, then submit for approval.</CardDescription>
                    </div>
                    {data?.sheet?.status ? <StatusBadge status={data.sheet.status} /> : null}
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                <Button type="button" variant="ghost" size="sm" onClick={onBack}>
                    <ChevronLeftIcon /> Back
                </Button>

                <div className="grid gap-4 sm:grid-cols-3">
                    <Field>
                        <FieldLabel>Period</FieldLabel>
                        <Select
                            value={selectedPeriodId}
                            items={(periodsQuery.data ?? []).map((item: PeriodView) => ({
                                value: item.id,
                                label: item.label,
                            }))}
                            onValueChange={(value) => {
                                if (!value) return;
                                setSelectedPeriodId(value);
                                setPage(1);
                            }}
                        >
                            <SelectTrigger aria-label="Period">
                                <SelectValue placeholder="Select period…" />
                            </SelectTrigger>
                            <SelectContent>
                                {(periodsQuery.data ?? []).map((item: PeriodView) => (
                                    <SelectItem key={item.id} value={item.id}>
                                        {item.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>
                    <Field>
                        <FieldLabel>From</FieldLabel>
                        <Input readOnly value={period?.startDate ?? ""} />
                    </Field>
                    <Field>
                        <FieldLabel>To</FieldLabel>
                        <Input readOnly value={period?.endDate ?? ""} />
                    </Field>
                </div>
                {period ? (
                    <p className="text-sm text-muted-foreground">
                        {period.label} · {formatPeriodRange(period.startDate, period.endDate)}
                    </p>
                ) : null}

                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.total === 0}
                    emptyTitle="Nothing to submit"
                    emptyDescription="Add at least one daily progress entry first."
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
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.items.map((entry: TimesheetEntryView) => (
                                <TableRow key={entry.id}>
                                    <TableCell className="whitespace-normal">{entry.groupName ?? "—"}</TableCell>
                                    <TableCell className="tabular-nums">{entry.actualDate}</TableCell>
                                    <TableCell className="tabular-nums">{formatTimeDisplay(entry.fromTime)}</TableCell>
                                    <TableCell className="tabular-nums">{formatTimeDisplay(entry.toTime)}</TableCell>
                                    <TableCell className="tabular-nums">{formatWorkHours(entry.workMinutes)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    {data && data.totalPages > 0 ? (
                        <CustomPagination
                            page={data.page}
                            totalPages={Math.max(data.totalPages, 1)}
                            totalItems={data.total}
                            pageSize={data.pageSize}
                            onPageChange={setPage}
                            showEnds
                        />
                    ) : null}
                    {data ? (
                        <p className="text-sm font-medium tabular-nums">
                            Period total: {formatWorkHours(data.totalMinutes)}
                        </p>
                    ) : null}
                </DataWrapper>

                <div className="flex flex-wrap gap-2">
                    <Button
                        disabled={!canSubmit || submitMutation.isPending || alreadySubmitted}
                        onClick={() => setConfirmOpen(true)}
                    >
                        {submitMutation.isPending ? <Loader2Icon className="animate-spin" /> : null}
                        {alreadySubmitted ? "Submitted" : "Submit"}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                            setSelectedPeriodId(periodId);
                            setPage(1);
                        }}
                    >
                        Reset
                    </Button>
                </div>
            </CardContent>

            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Submit this timesheet?</AlertDialogTitle>
                        <AlertDialogDescription>
                            You will not be able to edit entries for this period until it is rejected or reopened.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep editing</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                submitMutation.mutate(selectedPeriodId, {
                                    onSuccess: () => setConfirmOpen(false),
                                });
                            }}
                        >
                            Submit
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}
