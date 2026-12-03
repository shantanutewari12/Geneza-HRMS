"use client";

import {
    BanIcon,
    CheckCircle2Icon,
    ClockIcon,
    FilePenLineIcon,
    XCircleIcon,
    XIcon,
    type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CorrectionRequestDialog } from "@/features/attendance/components/correction-request-dialog";
import { CORRECTION_STATUS_LABELS, type CorrectionStatus } from "@/features/attendance/constants";
import { useCancelCorrection, useGetMyCorrections } from "@/features/attendance/hooks/use-attendance";
import { formatDateKey, formatTime12 } from "@/lib/date";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 5;

type Filter = "ALL" | Exclude<CorrectionStatus, "CANCELLED">;
const FILTERS: readonly Filter[] = ["ALL", "PENDING", "APPROVED", "REJECTED"];

const STATUS_VISUAL: Record<CorrectionStatus, { icon: LucideIcon; tile: string }> = {
    PENDING: { icon: ClockIcon, tile: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
    APPROVED: { icon: CheckCircle2Icon, tile: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    REJECTED: { icon: XCircleIcon, tile: "bg-destructive/10 text-destructive" },
    CANCELLED: { icon: BanIcon, tile: "bg-muted text-muted-foreground" },
};

/** The signed-in employee's correction requests (pending, approved or rejected), with a way to start a new one. */
export function MyCorrections() {
    const [page, setPage] = useState(1);
    const [filter, setFilter] = useState<Filter>("ALL");
    const [dialogOpen, setDialogOpen] = useState(false);
    const query = useGetMyCorrections(page, filter === "ALL" ? undefined : filter);
    const cancel = useCancelCorrection();
    const data = query.data;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Correction requests</CardTitle>
                <CardDescription>Request attendance corrections if something looks incorrect.</CardDescription>
                <CardAction>
                    <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
                        <FilePenLineIcon /> New request
                    </Button>
                </CardAction>
            </CardHeader>
            <CardContent className="space-y-4">
                <Tabs
                    value={filter}
                    onValueChange={(value) => {
                        setFilter(value as Filter);
                        setPage(1);
                    }}
                >
                    <TabsList className="w-full sm:w-fit">
                        {FILTERS.map((value) => (
                            <TabsTrigger key={value} value={value} className="sm:px-4">
                                {value === "ALL" ? "All" : CORRECTION_STATUS_LABELS[value]}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle={
                        filter === "ALL"
                            ? "No correction requests"
                            : `No ${CORRECTION_STATUS_LABELS[filter].toLowerCase()} requests`
                    }
                    emptyDescription="Requests you send to HR show up here."
                    onRetry={() => void query.refetch()}
                >
                    <ul className="divide-y">
                        {data?.items.map((item) => {
                            const { icon: Icon, tile } = STATUS_VISUAL[item.status];
                            return (
                                <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                                    <span
                                        className={cn(
                                            "flex size-9 shrink-0 items-center justify-center rounded-lg",
                                            tile,
                                        )}
                                    >
                                        <Icon className="size-4" aria-hidden />
                                    </span>
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                            <p className="font-medium">
                                                {formatDateKey(item.workDate, "EEE, dd MMM")}
                                                <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                                                    {formatTime12(item.clockIn)} – {formatTime12(item.clockOut)}
                                                </span>
                                            </p>
                                            <div className="flex items-center gap-1">
                                                <StatusBadge status={item.status} />
                                                {item.status === "PENDING" ? (
                                                    <Button
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        aria-label="Cancel request"
                                                        title="Cancel request"
                                                        disabled={cancel.isPending}
                                                        onClick={() => cancel.mutate(item.id)}
                                                    >
                                                        <XIcon />
                                                    </Button>
                                                ) : null}
                                            </div>
                                        </div>
                                        <p className="text-sm wrap-break-word text-muted-foreground">{item.reason}</p>
                                        {item.reviewNote ? (
                                            <p className="rounded-md bg-muted/50 px-2 py-1 text-xs wrap-break-word text-muted-foreground">
                                                <span className="font-medium text-foreground">HR note:</span>{" "}
                                                {item.reviewNote}
                                            </p>
                                        ) : null}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    {data && data.totalPages > 1 ? (
                        <CustomPagination
                            page={page}
                            totalPages={data.totalPages}
                            totalItems={data.total}
                            pageSize={PAGE_SIZE}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>
            <CorrectionRequestDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
        </Card>
    );
}
