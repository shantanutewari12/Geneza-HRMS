"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircleIcon, CalendarCheckIcon, Loader2Icon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { SelectField, TextField } from "@/components/layout/form-fields";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { isDateKey } from "@/features/attendance/utils/ist";
import { LEAVE_DAY_PART_LABELS, LEAVE_DAY_PARTS } from "@/features/leave/constants";
import { useApplyLeave, useGetMyBalances, usePreviewLeave } from "@/features/leave/hooks/use-leave";
import { applyLeaveSchema, type ApplyLeaveData, type ApplyLeaveInput } from "@/features/leave/schemas";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { cn } from "@/lib/utils";

type ApplyLeaveDialogProps = {
    open: boolean;
    onClose: () => void;
    /** Pre-selected first day ("YYYY-MM-DD"), for example the day clicked in the calendar. */
    startDate?: string;
};

export function ApplyLeaveDialog({ open, onClose, startDate }: ApplyLeaveDialogProps) {
    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent>
                {open ? <ApplyLeaveForm key={startDate ?? "new"} startDate={startDate} onClose={onClose} /> : null}
            </DialogContent>
        </Dialog>
    );
}

/** The value, but only once it has stopped changing for a moment, so the preview is not asked on every keystroke. */
function useSettled<T>(value: T, delayMs = 300): T {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), delayMs);
        return () => clearTimeout(timer);
    }, [value, delayMs]);
    return settled;
}

function ApplyLeaveForm({ startDate, onClose }: { startDate?: string; onClose: () => void }) {
    const apply = useApplyLeave();
    const online = useOnlineStatus();
    const balances = useGetMyBalances();
    const form = useForm<ApplyLeaveInput, unknown, ApplyLeaveData>({
        resolver: zodResolver(applyLeaveSchema),
        defaultValues: {
            leaveTypeId: "",
            startDate: startDate ?? "",
            endDate: startDate ?? "",
            dayPart: "FULL",
            reason: "",
        },
    });

    const leaveTypeId = useWatch({ control: form.control, name: "leaveTypeId" });
    const start = useWatch({ control: form.control, name: "startDate" });
    const end = useWatch({ control: form.control, name: "endDate" });
    const dayPart = useWatch({ control: form.control, name: "dayPart" }) ?? "FULL";
    const singleDay = start !== "" && start === end;
    const selectedType = balances.data?.balances.find((balance) => balance.leaveTypeId === leaveTypeId);
    const halfDayPossible = isDateKey(start) && selectedType?.allowHalfDay !== false;
    const durationHint = !isDateKey(start)
        ? "Pick the first day to take a half day."
        : selectedType?.allowHalfDay === false
          ? `${selectedType.name} can only be taken as full days.`
          : "A half day applies to one date. Picking one moves the last day back to the first.";

    // Picking a first day fills in the last day, and a last day before the first is brought along with it.
    useEffect(() => {
        if (isDateKey(start) && (!isDateKey(end) || end < start)) {
            form.setValue("endDate", start, { shouldValidate: form.formState.isSubmitted });
        }
    }, [start, end, form]);

    // A half day only makes sense for one date, and only for a type that allows it.
    useEffect(() => {
        if (dayPart !== "FULL" && (!singleDay || !halfDayPossible)) form.setValue("dayPart", "FULL");
    }, [singleDay, halfDayPossible, dayPart, form]);

    const typeOptions = useMemo(
        () =>
            (balances.data?.balances ?? []).map((balance) => ({
                value: balance.leaveTypeId,
                label: balance.unlimited
                    ? `${balance.name} (no limit)`
                    : `${balance.name} (${balance.available} ${balance.available === 1 ? "day" : "days"} left)`,
            })),
        [balances.data],
    );

    const period = useSettled(
        leaveTypeId && isDateKey(start) && isDateKey(end) && end >= start
            ? { leaveTypeId, startDate: start, endDate: end, dayPart }
            : null,
    );
    const preview = usePreviewLeave(period);
    const outcome = preview.data;

    function onSubmit(values: ApplyLeaveData) {
        apply.mutate(values, { onSuccess: onClose });
    }

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
            <DialogHeader>
                <DialogTitle>Apply for leave</DialogTitle>
                <DialogDescription>
                    Your approver decides. Weekly offs and company holidays are not counted against your balance.
                </DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-4">
                <SelectField
                    control={form.control}
                    name="leaveTypeId"
                    label="Leave type"
                    options={typeOptions}
                    placeholder={balances.isLoading ? "Loading…" : "Choose a leave type"}
                />
                <div className="grid grid-cols-2 gap-4">
                    <TextField control={form.control} name="startDate" label="From" type="date" />
                    <TextField control={form.control} name="endDate" label="To" type="date" />
                </div>
                <Field>
                    <FieldLabel id="leave-duration-label">Duration</FieldLabel>
                    <div
                        role="radiogroup"
                        aria-labelledby="leave-duration-label"
                        className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
                    >
                        {LEAVE_DAY_PARTS.map((value) => {
                            const selected = dayPart === value;
                            const disabled = value !== "FULL" && !halfDayPossible;
                            return (
                                <button
                                    key={value}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    disabled={disabled}
                                    onClick={() => {
                                        // A half day is for one date: bring the last day back to the first.
                                        if (value !== "FULL") form.setValue("endDate", start);
                                        form.setValue("dayPart", value);
                                    }}
                                    className={cn(
                                        "rounded-md px-2 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
                                        selected
                                            ? "bg-background text-foreground shadow-sm"
                                            : "text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    {LEAVE_DAY_PART_LABELS[value]}
                                </button>
                            );
                        })}
                    </div>
                    <FieldDescription>{durationHint}</FieldDescription>
                </Field>
                <TextField
                    control={form.control}
                    name="reason"
                    label="Reason"
                    multiline
                    placeholder="For example: family function, medical appointment"
                />
            </FieldGroup>

            <div aria-live="polite" className="min-h-12">
                {outcome ? (
                    <div
                        className={cn(
                            "flex items-start gap-3 rounded-xl border p-3 text-sm",
                            outcome.ok
                                ? "border-emerald-500/25 bg-emerald-500/8"
                                : "border-destructive/25 bg-destructive/8",
                        )}
                    >
                        {outcome.ok ? (
                            <CalendarCheckIcon
                                className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                aria-hidden
                            />
                        ) : (
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                        )}
                        <div className="min-w-0">
                            {outcome.ok ? (
                                <>
                                    <p className="font-medium">
                                        {outcome.days} {outcome.days === 1 ? "day" : "days"} of {outcome.typeName}
                                    </p>
                                    <p className="text-muted-foreground">
                                        {outcome.remainingAfter === null
                                            ? "No balance limit for this type."
                                            : `${outcome.remainingAfter} ${outcome.remainingAfter === 1 ? "day" : "days"} left after this.`}
                                    </p>
                                </>
                            ) : (
                                <p className="text-destructive">{outcome.message}</p>
                            )}
                        </div>
                    </div>
                ) : null}
            </div>

            {online ? null : (
                <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
                    You are offline. Leave requests are not saved for later, so connect to send this one.
                </p>
            )}

            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={apply.isPending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={apply.isPending || !online || outcome?.ok === false}>
                    {apply.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    Send request
                </Button>
            </DialogFooter>
        </form>
    );
}
