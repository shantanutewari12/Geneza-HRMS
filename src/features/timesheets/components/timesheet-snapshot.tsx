"use client";

import { ClipboardListIcon } from "lucide-react";
import Link from "next/link";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetTimesheetSnapshot } from "@/features/timesheets/hooks/use-timesheet";
import { formatPeriodRange, formatWorkHours } from "@/features/timesheets/utils/timesheet-format";

/** Dashboard card: current open period status and logged minutes. */
export function TimesheetSnapshot() {
    const query = useGetTimesheetSnapshot();
    const data = query.data;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Timesheets</CardTitle>
                <CardDescription>Current open period and hours logged.</CardDescription>
                <CardAction>
                    <Link href="/timesheet" className={buttonVariants({ variant: "outline", size: "sm" })}>
                        <ClipboardListIcon /> Open
                    </Link>
                </CardAction>
            </CardHeader>
            <CardContent>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    onRetry={() => void query.refetch()}
                >
                    {data ? (
                        <div className="space-y-2">
                            {data.period ? (
                                <>
                                    <p className="text-sm text-muted-foreground">
                                        {data.period.label} ·{" "}
                                        {formatPeriodRange(data.period.startDate, data.period.endDate)}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <StatusBadge status={data.period.status} />
                                        {data.status ? <StatusBadge status={data.status} /> : null}
                                        <span className="text-2xl font-semibold tracking-tight tabular-nums">
                                            {formatWorkHours(data.totalMinutes)}
                                        </span>
                                    </div>
                                </>
                            ) : (
                                <p className="text-sm text-muted-foreground">No open timesheet period right now.</p>
                            )}
                        </div>
                    ) : null}
                </DataWrapper>
            </CardContent>
        </Card>
    );
}
