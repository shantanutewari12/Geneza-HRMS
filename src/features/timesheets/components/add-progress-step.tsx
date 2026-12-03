"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronLeftIcon, Loader2Icon } from "lucide-react";
import { useEffect, useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SelectField, TextField } from "@/components/layout/form-fields";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    useCreateTimesheetEntry,
    useGetGroups,
    useGetMyTimesheet,
    useGetTimesheetEntry,
    useUpdateTimesheetEntry,
} from "@/features/timesheets/hooks/use-timesheet";
import { timesheetEntrySchema, type TimesheetEntryInput } from "@/features/timesheets/schemas";
import { formatPeriodRange, formatWorkHours } from "@/features/timesheets/utils/timesheet-format";
import {
    formatClockHours,
    formatDecimalHours,
    minutesBetween,
    parseTimeToMinutes,
} from "@/features/timesheets/utils/work-hours";

type AddProgressStepProps = {
    periodId: string;
    entryId: string | null;
    onBack: () => void;
    onSaved: () => void;
};

const blank = (periodId: string): TimesheetEntryInput => ({
    periodId,
    actualDate: "",
    groupId: "",
    invoicable: false,
    itemVal: null,
    fromTime: "",
    toTime: "",
    remarks: null,
});

/** Step 2: create or edit a daily progress line. */
export function AddProgressStep({ periodId, entryId, onBack, onSaved }: AddProgressStepProps) {
    const sheetQuery = useGetMyTimesheet(periodId);
    const entryQuery = useGetTimesheetEntry(entryId);
    const projectsQuery = useGetGroups(true);
    const createMutation = useCreateTimesheetEntry();
    const updateMutation = useUpdateTimesheetEntry();

    const form = useForm<TimesheetEntryInput>({
        resolver: zodResolver(timesheetEntrySchema),
        defaultValues: blank(periodId),
    });

    const period = sheetQuery.data?.period;
    const invoicable = useWatch({ control: form.control, name: "invoicable" });
    const fromTime = useWatch({ control: form.control, name: "fromTime" });
    const toTime = useWatch({ control: form.control, name: "toTime" });

    useEffect(() => {
        form.setValue("periodId", periodId);
    }, [form, periodId]);

    useEffect(() => {
        if (!entryQuery.data) return;
        const entry = entryQuery.data;
        form.reset({
            periodId: entry.periodId,
            actualDate: entry.actualDate,
            groupId: entry.groupId ?? "",
            invoicable: entry.invoicable,
            itemVal: entry.itemVal,
            fromTime: entry.fromTime,
            toTime: entry.toTime,
            remarks: entry.remarks,
        });
    }, [entryQuery.data, form]);

    useEffect(() => {
        if (!invoicable) form.setValue("itemVal", null);
    }, [form, invoicable]);

    const liveMinutes = useMemo(() => {
        if (!fromTime || !toTime) return null;
        if (parseTimeToMinutes(fromTime) === null || parseTimeToMinutes(toTime) === null) return null;
        try {
            return minutesBetween(fromTime, toTime);
        } catch {
            return null;
        }
    }, [fromTime, toTime]);

    const projectOptions = (projectsQuery.data ?? []).map((project: { id: string; name: string }) => ({
        value: project.id,
        label: project.name,
    }));
    const saving = createMutation.isPending || updateMutation.isPending;
    const canEdit = sheetQuery.data?.canEdit !== false;

    const onSubmit = form.handleSubmit(async (values) => {
        if (entryId) {
            await updateMutation.mutateAsync({ ...values, entryId });
        } else {
            await createMutation.mutateAsync(values);
        }
        form.reset(blank(periodId));
        onSaved();
    });

    return (
        <Card>
            <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <CardTitle>2. Add daily progress</CardTitle>
                        <CardDescription>
                            {period
                                ? `${period.label} · ${formatPeriodRange(period.startDate, period.endDate)}`
                                : "Log hours for the selected period."}
                        </CardDescription>
                    </div>
                    {sheetQuery.data?.status ? <StatusBadge status={sheetQuery.data.status} /> : null}
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                <Button type="button" variant="ghost" size="sm" onClick={onBack}>
                    <ChevronLeftIcon /> Back
                </Button>
                <DataWrapper
                    isLoading={sheetQuery.isLoading || (Boolean(entryId) && entryQuery.isLoading)}
                    isError={sheetQuery.isError || entryQuery.isError}
                    error={sheetQuery.error ?? entryQuery.error}
                    onRetry={() => {
                        void sheetQuery.refetch();
                        void entryQuery.refetch();
                    }}
                >
                    <form onSubmit={onSubmit} className="space-y-4">
                        <FieldGroup className="grid gap-4 sm:grid-cols-2">
                            <TextField
                                control={form.control}
                                name="actualDate"
                                label="Actual date"
                                type="date"
                                disabled={!canEdit}
                            />
                            <SelectField
                                control={form.control}
                                name="groupId"
                                label="Project"
                                options={projectOptions}
                                placeholder={projectsQuery.isLoading ? "Loading…" : "Choose a project"}
                                disabled={!canEdit}
                            />
                            <Controller
                                control={form.control}
                                name="invoicable"
                                render={({ field, fieldState }) => (
                                    <Field data-invalid={fieldState.invalid}>
                                        <FieldLabel>Invoicable</FieldLabel>
                                        <Select
                                            value={field.value ? "yes" : "no"}
                                            items={[
                                                { value: "no", label: "No" },
                                                { value: "yes", label: "Yes" },
                                            ]}
                                            disabled={!canEdit}
                                            onValueChange={(value) => field.onChange(value === "yes")}
                                        >
                                            <SelectTrigger aria-label="Invoicable">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="no">No</SelectItem>
                                                <SelectItem value="yes">Yes</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
                                    </Field>
                                )}
                            />
                            <TextField
                                control={form.control}
                                name="itemVal"
                                label="Item val"
                                disabled={!canEdit || !invoicable}
                                placeholder={invoicable ? "Invoice / item reference" : "Only when invoicable"}
                            />
                            <TextField
                                control={form.control}
                                name="fromTime"
                                label="From"
                                type="time"
                                disabled={!canEdit}
                            />
                            <TextField
                                control={form.control}
                                name="toTime"
                                label="To"
                                type="time"
                                disabled={!canEdit}
                            />
                            <Field>
                                <FieldLabel>Work hours</FieldLabel>
                                <Input
                                    readOnly
                                    value={
                                        liveMinutes === null
                                            ? ""
                                            : `${formatClockHours(liveMinutes)} / ${formatDecimalHours(liveMinutes)} h`
                                    }
                                    placeholder="Calculated from From / To"
                                />
                                {liveMinutes !== null ? (
                                    <p className="text-xs text-muted-foreground">{formatWorkHours(liveMinutes)}</p>
                                ) : null}
                            </Field>
                            <TextField
                                control={form.control}
                                name="remarks"
                                label="Remarks"
                                multiline
                                disabled={!canEdit}
                            />
                        </FieldGroup>
                        <div className="flex flex-wrap gap-2">
                            <Button type="submit" disabled={!canEdit || saving}>
                                {saving ? <Loader2Icon className="animate-spin" /> : null}
                                Save
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={saving}
                                onClick={() => form.reset(blank(periodId))}
                            >
                                Reset
                            </Button>
                        </div>
                    </form>
                </DataWrapper>
            </CardContent>
        </Card>
    );
}
