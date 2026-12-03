"use client";

import { FilePenLineIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CorrectionRequestDialog } from "@/features/attendance/components/correction-request-dialog";
import { useCancelCorrection, useGetMyCorrections } from "@/features/attendance/hooks/use-attendance";
import { formatDateKey, formatTime } from "@/lib/date";

const PAGE_SIZE = 5;

/** The signed-in employee's correction requests, with a way to start a new one. */
export function MyCorrections() {
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const query = useGetMyCorrections(page);
    const cancel = useCancelCorrection();
    const data = query.data;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Correction requests</CardTitle>
                <CardDescription>Missed a punch? Ask HR to fix the day.</CardDescription>
                <CardAction>
                    <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
                        <FilePenLineIcon /> New request
                    </Button>
                </CardAction>
            </CardHeader>
            <CardContent className="space-y-4">
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle="No correction requests"
                    emptyDescription="Requests you send to HR show up here."
                    onRetry={() => void query.refetch()}
                >
                    <ul className="divide-y">
                        {data?.items.map((item) => (
                            <li
                                key={item.id}
                                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                            >
                                <div className="min-w-0 space-y-0.5">
                                    <p className="font-medium">
                                        {formatDateKey(item.workDate, "EEE, dd MMM")}
                                        <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                                            {formatTime(item.clockIn)} – {formatTime(item.clockOut)}
                                        </span>
                                    </p>
                                    <p className="text-xs wrap-break-word text-muted-foreground">{item.reason}</p>
                                    {item.reviewNote ? (
                                        <p className="text-xs wrap-break-word text-muted-foreground">
                                            HR: {item.reviewNote}
                                        </p>
                                    ) : null}
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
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
                            </li>
                        ))}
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
