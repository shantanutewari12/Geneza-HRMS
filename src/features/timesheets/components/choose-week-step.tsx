"use client";

import { useMemo, useState } from "react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useGetOpenPeriods } from "@/features/timesheets/hooks/use-timesheet";
import { formatPeriodRange } from "@/features/timesheets/utils/timesheet-format";
import type { PeriodView } from "@/server/services/timesheets";

type ChooseWeekStepProps = {
    selectedPeriodId?: string;
    onSelectPeriod: (periodId: string) => void;
    onReset: () => void;
    onAdd: (periodId: string) => void;
};

/** Step 1: pick an open period, then continue to daily progress. */
export function ChooseWeekStep({ selectedPeriodId, onSelectPeriod, onReset, onAdd }: ChooseWeekStepProps) {
    const query = useGetOpenPeriods();
    const periods = useMemo(() => query.data ?? [], [query.data]);
    const [localId, setLocalId] = useState(selectedPeriodId ?? "");

    const selected = useMemo(
        () => periods.find((period: PeriodView) => period.id === (localId || selectedPeriodId)),
        [localId, periods, selectedPeriodId],
    );

    return (
        <Card>
            <CardHeader>
                <CardTitle>1. Choose week</CardTitle>
                <CardDescription>Select an open timesheet period to log daily progress.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={periods.length === 0}
                    emptyTitle="No open periods"
                    emptyDescription="Ask HR to open a timesheet period before you can log time."
                    onRetry={() => void query.refetch()}
                >
                    <div className="grid gap-4 sm:grid-cols-3">
                        <Field>
                            <FieldLabel>Period</FieldLabel>
                            <Select
                                value={selected?.id ?? null}
                                items={periods.map((period: PeriodView) => ({
                                    value: period.id,
                                    label: period.label,
                                }))}
                                onValueChange={(value) => {
                                    if (!value) return;
                                    setLocalId(value);
                                    onSelectPeriod(value);
                                }}
                            >
                                <SelectTrigger aria-label="Period">
                                    <SelectValue placeholder="Select period…" />
                                </SelectTrigger>
                                <SelectContent>
                                    {periods.map((period: PeriodView) => (
                                        <SelectItem key={period.id} value={period.id}>
                                            {period.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field>
                            <FieldLabel>From</FieldLabel>
                            <Input readOnly value={selected?.startDate ?? ""} placeholder="—" />
                        </Field>
                        <Field>
                            <FieldLabel>To</FieldLabel>
                            <Input readOnly value={selected?.endDate ?? ""} placeholder="—" />
                        </Field>
                    </div>
                    {selected ? (
                        <p className="text-sm text-muted-foreground">
                            {formatPeriodRange(selected.startDate, selected.endDate)}
                        </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                        <Button disabled={!selected} onClick={() => selected && onAdd(selected.id)}>
                            Add
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setLocalId("");
                                onReset();
                            }}
                        >
                            Reset
                        </Button>
                    </div>
                </DataWrapper>
            </CardContent>
        </Card>
    );
}
