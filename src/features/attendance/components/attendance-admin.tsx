"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckIcon, FilePenLineIcon, Loader2Icon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SelectField, TextField } from "@/components/layout/form-fields";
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
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { PunchLocation } from "@/features/attendance/components/punch-location";
import {
    CORRECTION_STATUS_LABELS,
    CORRECTION_STATUSES,
    PUNCH_KIND_LABELS,
    PUNCH_REVIEW_REASON_LABELS,
    type CorrectionStatus,
} from "@/features/attendance/constants";
import {
    useCreateHoliday,
    useDeleteHoliday,
    useGetCorrectionsForReview,
    useGetFlaggedPunches,
    useGetHolidays,
    useHrCorrection,
    useReviewCorrection,
    useReviewFlaggedPunch,
} from "@/features/attendance/hooks/use-attendance";
import {
    createHolidaySchema,
    hrCorrectionSchema,
    type CreateHolidayInput,
    type HrCorrectionInput,
} from "@/features/attendance/schemas";
import { useGetEmployeeOptions } from "@/features/employees/hooks/use-employees";
import { formatDateKey, formatDateTime, formatTime } from "@/lib/date";

const ALL = "all";

type AttendanceAdminProps = {
    canCorrect: boolean;
    canManageHolidays: boolean;
    currentYear: number;
};

export function AttendanceAdmin({ canCorrect, canManageHolidays, currentYear }: AttendanceAdminProps) {
    const defaultTab = canCorrect ? "corrections" : "holidays";
    return (
        <Tabs defaultValue={defaultTab} className="space-y-4">
            <TabsList>
                {canCorrect ? <TabsTrigger value="corrections">Correction requests</TabsTrigger> : null}
                {canCorrect ? <TabsTrigger value="flagged">Flagged punches</TabsTrigger> : null}
                {canManageHolidays ? <TabsTrigger value="holidays">Holidays</TabsTrigger> : null}
            </TabsList>
            {canCorrect ? (
                <TabsContent value="corrections">
                    <CorrectionsQueue />
                </TabsContent>
            ) : null}
            {canCorrect ? (
                <TabsContent value="flagged">
                    <FlaggedPunches />
                </TabsContent>
            ) : null}
            {canManageHolidays ? (
                <TabsContent value="holidays">
                    <Holidays initialYear={currentYear} />
                </TabsContent>
            ) : null}
        </Tabs>
    );
}

// ---------------------------------------------------------------- correction requests

type ReviewTarget = { id: string; employeeName: string; workDate: string; decision: "APPROVE" | "REJECT" };

function CorrectionsQueue() {
    const [status, setStatus] = useState<string>("PENDING");
    const [page, setPage] = useState(1);
    const [review, setReview] = useState<ReviewTarget | null>(null);
    const [recording, setRecording] = useState(false);
    const query = useGetCorrectionsForReview({
        status: status === ALL ? undefined : (status as CorrectionStatus),
        page,
    });
    const data = query.data;

    const statusItems = [
        { value: ALL, label: "All requests" },
        ...CORRECTION_STATUSES.map((value) => ({ value, label: CORRECTION_STATUS_LABELS[value] })),
    ];

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
                    <Button onClick={() => setRecording(true)}>
                        <FilePenLineIcon /> Correct an employee&apos;s day
                    </Button>
                </div>

                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle="Nothing to review"
                    emptyDescription={status === "PENDING" ? "There are no pending correction requests." : undefined}
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Employee</TableHead>
                                <TableHead>Day</TableHead>
                                <TableHead>Requested times</TableHead>
                                <TableHead>Reason</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-28" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.items.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>
                                        <p className="font-medium">{item.employeeName}</p>
                                        <p className="text-xs text-muted-foreground">{item.employeeCode}</p>
                                    </TableCell>
                                    <TableCell>{formatDateKey(item.workDate, "EEE, dd MMM")}</TableCell>
                                    <TableCell className="tabular-nums">
                                        {formatTime(item.clockIn)} – {formatTime(item.clockOut)}
                                    </TableCell>
                                    <TableCell className="max-w-72 whitespace-normal">
                                        <p className="wrap-break-word">{item.reason}</p>
                                        {item.reviewNote ? (
                                            <p className="text-xs wrap-break-word text-muted-foreground">
                                                {item.reviewedByName ? `${item.reviewedByName}: ` : ""}
                                                {item.reviewNote}
                                            </p>
                                        ) : null}
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={item.status} />
                                    </TableCell>
                                    <TableCell>
                                        {item.status === "PENDING" ? (
                                            <div className="flex justify-end gap-1">
                                                <Button
                                                    size="icon-sm"
                                                    variant="outline"
                                                    aria-label="Approve"
                                                    title="Approve"
                                                    onClick={() =>
                                                        setReview({
                                                            id: item.id,
                                                            employeeName: item.employeeName,
                                                            workDate: item.workDate,
                                                            decision: "APPROVE",
                                                        })
                                                    }
                                                >
                                                    <CheckIcon />
                                                </Button>
                                                <Button
                                                    size="icon-sm"
                                                    variant="outline"
                                                    aria-label="Reject"
                                                    title="Reject"
                                                    onClick={() =>
                                                        setReview({
                                                            id: item.id,
                                                            employeeName: item.employeeName,
                                                            workDate: item.workDate,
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
                            ))}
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
            <ReviewDialog target={review} onClose={() => setReview(null)} />
            <HrCorrectionDialog open={recording} onClose={() => setRecording(false)} />
        </Card>
    );
}

function ReviewDialog({ target, onClose }: { target: ReviewTarget | null; onClose: () => void }) {
    return (
        <Dialog open={target !== null} onOpenChange={(next) => !next && onClose()}>
            <DialogContent>
                {target ? <ReviewForm key={target.id} target={target} onClose={onClose} /> : null}
            </DialogContent>
        </Dialog>
    );
}

function ReviewForm({ target, onClose }: { target: ReviewTarget; onClose: () => void }) {
    const review = useReviewCorrection();
    const [note, setNote] = useState("");
    const [error, setError] = useState<string | null>(null);
    const approving = target.decision === "APPROVE";

    function submit(event: React.FormEvent) {
        event.preventDefault();
        if (!approving && note.trim().length < 3) {
            setError("Say why the request is being rejected.");
            return;
        }
        review.mutate(
            { correctionId: target.id, decision: target.decision, note: note.trim() || null },
            { onSuccess: onClose },
        );
    }

    return (
        <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
                <DialogTitle>{approving ? "Approve correction" : "Reject correction"}</DialogTitle>
                <DialogDescription>
                    {approving
                        ? `${target.employeeName}'s punches for ${formatDateKey(target.workDate)} will be replaced with the requested times. The old punches stay in the history.`
                        : `${target.employeeName} will see your reason.`}
                </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
                <label htmlFor="review-note" className="text-sm font-medium">
                    {approving ? "Note (optional)" : "Reason"}
                </label>
                <Textarea
                    id="review-note"
                    value={note}
                    onChange={(event) => {
                        setNote(event.target.value);
                        setError(null);
                    }}
                    aria-invalid={error !== null}
                />
                {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={review.isPending}>
                    Cancel
                </Button>
                <Button type="submit" variant={approving ? "default" : "destructive"} disabled={review.isPending}>
                    {review.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    {approving ? "Approve" : "Reject"}
                </Button>
            </DialogFooter>
        </form>
    );
}

function HrCorrectionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent>{open ? <HrCorrectionForm onClose={onClose} /> : null}</DialogContent>
        </Dialog>
    );
}

function HrCorrectionForm({ onClose }: { onClose: () => void }) {
    const correct = useHrCorrection();
    const employees = useGetEmployeeOptions();
    const options = useMemo(
        () =>
            (employees.data ?? []).map((person) => ({
                value: person.id,
                label: `${person.name} (${person.employeeCode})`,
            })),
        [employees.data],
    );
    const form = useForm<HrCorrectionInput>({
        resolver: zodResolver(hrCorrectionSchema),
        defaultValues: { employeeId: "", workDate: "", clockInTime: "09:30", clockOutTime: "18:30", reason: "" },
    });

    return (
        <form
            onSubmit={form.handleSubmit((values) => correct.mutate(values, { onSuccess: onClose }))}
            noValidate
            className="space-y-4"
        >
            <DialogHeader>
                <DialogTitle>Correct an employee&apos;s day</DialogTitle>
                <DialogDescription>
                    Replaces that day&apos;s punches straight away and is recorded in the audit log. You cannot correct
                    your own attendance.
                </DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-4">
                <SelectField
                    control={form.control}
                    name="employeeId"
                    label="Employee"
                    options={options}
                    placeholder="Choose an employee"
                />
                <TextField control={form.control} name="workDate" label="Day" type="date" />
                <div className="grid grid-cols-2 gap-4">
                    <TextField control={form.control} name="clockInTime" label="Clock in" type="time" />
                    <TextField control={form.control} name="clockOutTime" label="Clock out" type="time" />
                </div>
                <TextField control={form.control} name="reason" label="Reason" multiline />
            </FieldGroup>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={correct.isPending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={correct.isPending}>
                    {correct.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    Apply correction
                </Button>
            </DialogFooter>
        </form>
    );
}

// ---------------------------------------------------------------- flagged punches

function FlaggedPunches() {
    const [page, setPage] = useState(1);
    const [includeReviewed, setIncludeReviewed] = useState(false);
    const query = useGetFlaggedPunches({ includeReviewed, page });
    const review = useReviewFlaggedPunch();
    const data = query.data;

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <p className="text-sm text-muted-foreground">
                        Punches whose device clock disagreed with the server, or that were saved offline and synced
                        later.
                    </p>
                    <label className="flex items-center gap-2 text-sm whitespace-nowrap">
                        <Checkbox
                            checked={includeReviewed}
                            onCheckedChange={(checked) => {
                                setIncludeReviewed(checked === true);
                                setPage(1);
                            }}
                        />
                        Show reviewed
                    </label>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle="No flagged punches"
                    emptyDescription="Everything looks normal."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Employee</TableHead>
                                <TableHead>Punch</TableHead>
                                <TableHead className="hidden md:table-cell">Device clock</TableHead>
                                <TableHead>Why flagged</TableHead>
                                <TableHead className="w-28" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.items.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>
                                        <p className="font-medium">{item.employeeName}</p>
                                        <p className="text-xs text-muted-foreground">{item.employeeCode}</p>
                                    </TableCell>
                                    <TableCell>
                                        <p>{PUNCH_KIND_LABELS[item.kind]}</p>
                                        <p className="text-xs text-muted-foreground tabular-nums">
                                            {formatDateTime(item.punchedAt)}
                                        </p>
                                    </TableCell>
                                    <TableCell className="hidden tabular-nums md:table-cell">
                                        {formatDateTime(item.deviceTime)}
                                        <p className="text-xs text-muted-foreground">
                                            Received {formatDateTime(item.serverReceivedAt)}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        {item.reviewReason ? PUNCH_REVIEW_REASON_LABELS[item.reviewReason] : "—"}
                                        <PunchLocation
                                            className="mt-1 flex"
                                            location={
                                                item.locationStatus
                                                    ? {
                                                          status: item.locationStatus,
                                                          city: item.locationCity,
                                                          state: item.locationState,
                                                          country: item.locationCountry,
                                                          accuracyM: item.locationAccuracyM,
                                                      }
                                                    : null
                                            }
                                        />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {item.reviewedAt ? (
                                            <Badge variant="outline">Reviewed</Badge>
                                        ) : (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={review.isPending}
                                                onClick={() => review.mutate(item.id)}
                                            >
                                                Mark reviewed
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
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
        </Card>
    );
}

// ---------------------------------------------------------------- holidays

function Holidays({ initialYear }: { initialYear: number }) {
    const [year, setYear] = useState(initialYear);
    const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
    const query = useGetHolidays(year);
    const create = useCreateHoliday();
    const remove = useDeleteHoliday();
    const form = useForm<CreateHolidayInput>({
        resolver: zodResolver(createHolidaySchema),
        defaultValues: { date: "", name: "" },
    });

    return (
        <Card>
            <CardContent className="space-y-4">
                <form
                    onSubmit={form.handleSubmit((values) =>
                        create.mutate(values, {
                            onSuccess: () => {
                                setYear(Number(values.date.slice(0, 4)));
                                form.reset({ date: "", name: "" });
                            },
                        }),
                    )}
                    noValidate
                    className="grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-start"
                >
                    <TextField control={form.control} name="date" label="Date" type="date" />
                    <TextField control={form.control} name="name" label="Holiday name" placeholder="e.g. Diwali" />
                    <Button type="submit" disabled={create.isPending} className="sm:mt-[1.625rem]">
                        {create.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <PlusIcon />}
                        Add holiday
                    </Button>
                </form>

                <div className="flex items-center justify-between">
                    <h2 className="font-medium">Holidays in {year}</h2>
                    <div className="flex items-center gap-1">
                        <Button variant="outline" size="sm" onClick={() => setYear((current) => current - 1)}>
                            {year - 1}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setYear((current) => current + 1)}>
                            {year + 1}
                        </Button>
                    </div>
                </div>

                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={query.data?.length === 0}
                    emptyTitle={`No holidays in ${year}`}
                    emptyDescription="Weekends are weekly offs automatically. Add public holidays here."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Holiday</TableHead>
                                <TableHead className="w-12" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.map((holiday) => (
                                <TableRow key={holiday.id}>
                                    <TableCell className="tabular-nums">{formatDateKey(holiday.date)}</TableCell>
                                    <TableCell>{holiday.name}</TableCell>
                                    <TableCell>
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={`Remove ${holiday.name}`}
                                            title="Remove"
                                            onClick={() => setRemoving({ id: holiday.id, name: holiday.name })}
                                        >
                                            <Trash2Icon />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </DataWrapper>
            </CardContent>

            <AlertDialog open={removing !== null} onOpenChange={(next) => !next && setRemoving(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            The day becomes a normal working day on everyone&apos;s calendar, and anyone without punches
                            that day will count as absent.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep it</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                if (removing) remove.mutate(removing.id);
                                setRemoving(null);
                            }}
                        >
                            Remove holiday
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}
