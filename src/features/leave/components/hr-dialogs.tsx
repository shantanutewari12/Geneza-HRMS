"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { NumberField, SelectField, TextField } from "@/components/layout/form-fields";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { isDateKey } from "@/features/attendance/utils/ist";
import { LEAVE_DAY_PART_LABELS, LEAVE_DAY_PARTS } from "@/features/leave/constants";
import { useAdjustBalance, useRecordLeave } from "@/features/leave/hooks/use-leave";
import {
    adjustBalanceSchema,
    hrRecordLeaveSchema,
    type AdjustBalanceInput,
    type HrRecordLeaveInput,
} from "@/features/leave/schemas";
import type { BalanceView } from "@/server/services/leave";

/** Whose balance an HR action is about, with the types that person can use. */
export type HrTarget = { employeeId: string; name: string; balances: BalanceView[]; year: number };

const typeOptions = (balances: readonly BalanceView[]) =>
    balances.map((balance) => ({
        value: balance.leaveTypeId,
        label: balance.unlimited ? `${balance.name} (no limit)` : `${balance.name} (${balance.available} left)`,
    }));

// ---------------------------------------------------------------- record leave

export function RecordLeaveDialog({ target, onClose }: { target: HrTarget | null; onClose: () => void }) {
    return (
        <Dialog open={target !== null} onOpenChange={(next) => !next && onClose()}>
            <DialogContent>
                {target ? <RecordLeaveForm key={target.employeeId} target={target} onClose={onClose} /> : null}
            </DialogContent>
        </Dialog>
    );
}

function RecordLeaveForm({ target, onClose }: { target: HrTarget; onClose: () => void }) {
    const record = useRecordLeave();
    const form = useForm<HrRecordLeaveInput>({
        resolver: zodResolver(hrRecordLeaveSchema),
        defaultValues: {
            employeeId: target.employeeId,
            leaveTypeId: "",
            startDate: "",
            endDate: "",
            dayPart: "FULL",
            reason: "",
        },
    });
    const start = useWatch({ control: form.control, name: "startDate" });
    const end = useWatch({ control: form.control, name: "endDate" });
    const dayPart = useWatch({ control: form.control, name: "dayPart" }) ?? "FULL";
    const singleDay = start !== "" && start === end;

    useEffect(() => {
        if (isDateKey(start) && (!isDateKey(end) || end < start)) {
            form.setValue("endDate", start, { shouldValidate: form.formState.isSubmitted });
        }
    }, [start, end, form]);
    useEffect(() => {
        if (!singleDay && dayPart !== "FULL") form.setValue("dayPart", "FULL");
    }, [singleDay, dayPart, form]);

    return (
        <form
            onSubmit={form.handleSubmit((values) => record.mutate(values, { onSuccess: onClose }))}
            noValidate
            className="space-y-4"
        >
            <DialogHeader>
                <DialogTitle>Record leave for {target.name}</DialogTitle>
                <DialogDescription>
                    Saved as approved straight away, including dates in the past. The balance and overlap rules still
                    apply, and it is recorded in the audit log.
                </DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-4">
                <SelectField
                    control={form.control}
                    name="leaveTypeId"
                    label="Leave type"
                    options={typeOptions(target.balances)}
                    placeholder="Choose a leave type"
                />
                <div className="grid grid-cols-2 gap-4">
                    <TextField control={form.control} name="startDate" label="From" type="date" />
                    <TextField control={form.control} name="endDate" label="To" type="date" />
                </div>
                {singleDay ? (
                    <SelectField
                        control={form.control}
                        name="dayPart"
                        label="Duration"
                        options={LEAVE_DAY_PARTS.map((value) => ({ value, label: LEAVE_DAY_PART_LABELS[value] }))}
                    />
                ) : null}
                <TextField control={form.control} name="reason" label="Reason" multiline />
            </FieldGroup>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={record.isPending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={record.isPending}>
                    {record.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    Record leave
                </Button>
            </DialogFooter>
        </form>
    );
}

// ---------------------------------------------------------------- adjust balance

export function AdjustBalanceDialog({ target, onClose }: { target: HrTarget | null; onClose: () => void }) {
    return (
        <Dialog open={target !== null} onOpenChange={(next) => !next && onClose()}>
            <DialogContent>
                {target ? <AdjustBalanceForm key={target.employeeId} target={target} onClose={onClose} /> : null}
            </DialogContent>
        </Dialog>
    );
}

function AdjustBalanceForm({ target, onClose }: { target: HrTarget; onClose: () => void }) {
    const adjust = useAdjustBalance();
    const adjustable = target.balances.filter((balance) => !balance.unlimited);
    const form = useForm<AdjustBalanceInput>({
        resolver: zodResolver(adjustBalanceSchema),
        defaultValues: { employeeId: target.employeeId, leaveTypeId: "", year: target.year, reason: "" },
    });

    return (
        <form
            onSubmit={form.handleSubmit((values) => adjust.mutate(values, { onSuccess: onClose }))}
            noValidate
            className="space-y-4"
        >
            <DialogHeader>
                <DialogTitle>Adjust {target.name}&apos;s balance</DialogTitle>
                <DialogDescription>
                    Changes the {target.year} allowance. Use a positive number to add days and a negative one to take
                    them away. The reason is kept in the audit log.
                </DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-4">
                <SelectField
                    control={form.control}
                    name="leaveTypeId"
                    label="Leave type"
                    options={typeOptions(adjustable)}
                    placeholder="Choose a leave type"
                />
                <NumberField
                    control={form.control}
                    name="days"
                    label="Days to add or remove"
                    description="Whole or half days, for example 2 or -0.5."
                    step={0.5}
                />
                <TextField
                    control={form.control}
                    name="reason"
                    label="Reason"
                    multiline
                    placeholder="For example: compensatory off for weekend support"
                />
            </FieldGroup>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={adjust.isPending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={adjust.isPending}>
                    {adjust.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    Save adjustment
                </Button>
            </DialogFooter>
        </form>
    );
}
