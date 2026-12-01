"use client";

import { FilePenLineIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Day</TableHead>
                                <TableHead>Requested</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-10" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.items.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>
                                        <p className="font-medium">{formatDateKey(item.workDate, "EEE, dd MMM")}</p>
                                        <p
                                            className="max-w-56 truncate text-xs text-muted-foreground"
                                            title={item.reason}
                                        >
                                            {item.reason}
                                        </p>
                                        {item.reviewNote ? (
                                            <p
                                                className="max-w-56 truncate text-xs text-muted-foreground"
                                                title={item.reviewNote}
                                            >
                                                HR: {item.reviewNote}
                                            </p>
                                        ) : null}
                                    </TableCell>
                                    <TableCell className="tabular-nums">
                                        {formatTime(item.clockIn)} – {formatTime(item.clockOut)}
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={item.status} />
                                    </TableCell>
                                    <TableCell>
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
