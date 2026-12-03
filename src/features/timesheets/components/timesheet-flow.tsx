"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { AddProgressStep } from "@/features/timesheets/components/add-progress-step";
import { ChooseWeekStep } from "@/features/timesheets/components/choose-week-step";
import { SubmitStep } from "@/features/timesheets/components/submit-step";
import { ViewDetailsStep } from "@/features/timesheets/components/view-details-step";
import type { TimesheetStep } from "@/features/timesheets/constants";

function parseStep(value: string | null): TimesheetStep {
    const n = Number(value);
    if (n === 2 || n === 3 || n === 4) return n;
    return 1;
}

/** Employee timesheet wizard: choose week → add progress → view → submit. */
export function TimesheetFlow() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const step = parseStep(searchParams.get("step"));
    const periodId = searchParams.get("period") ?? undefined;
    const entryId = searchParams.get("entry");

    const go = useCallback(
        (next: { step?: TimesheetStep; period?: string | null; entry?: string | null; clearEntry?: boolean }) => {
            const params = new URLSearchParams(searchParams.toString());
            if (next.step !== undefined) params.set("step", String(next.step));
            if (next.period === null) params.delete("period");
            else if (next.period !== undefined) params.set("period", next.period);
            if (next.clearEntry || next.entry === null) params.delete("entry");
            else if (next.entry !== undefined) params.set("entry", next.entry);
            const query = params.toString();
            router.push(query ? `/timesheet?${query}` : "/timesheet");
        },
        [router, searchParams],
    );

    const content = useMemo(() => {
        if (step === 2 && periodId) {
            return (
                <AddProgressStep
                    periodId={periodId}
                    entryId={entryId}
                    onBack={() => go({ step: 1, clearEntry: true })}
                    onSaved={() => go({ step: 3, period: periodId, clearEntry: true })}
                />
            );
        }
        if (step === 3 && periodId) {
            return (
                <ViewDetailsStep
                    periodId={periodId}
                    onBack={() => go({ step: 2, period: periodId, clearEntry: true })}
                    onEdit={(id) => go({ step: 2, period: periodId, entry: id })}
                    onSubmitStep={() => go({ step: 4, period: periodId, clearEntry: true })}
                />
            );
        }
        if (step === 4 && periodId) {
            return (
                <SubmitStep periodId={periodId} onBack={() => go({ step: 3, period: periodId, clearEntry: true })} />
            );
        }
        return (
            <ChooseWeekStep
                selectedPeriodId={periodId}
                onSelectPeriod={(id) => go({ step: 1, period: id, clearEntry: true })}
                onReset={() => go({ step: 1, period: null, clearEntry: true })}
                onAdd={(id) => go({ step: 2, period: id, clearEntry: true })}
            />
        );
    }, [entryId, go, periodId, step]);

    return content;
}
