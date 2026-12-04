"use client";

import { DownloadIcon, EyeIcon } from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PayslipDetail } from "@/features/payroll/components/payslip-detail";
import { useGetMyPayslip, useGetMyPayslips } from "@/features/payroll/hooks/use-payroll";
import { formatMoney } from "@/features/payroll/utils/payroll-format";
import { cn } from "@/lib/utils";
import type { PayslipView } from "@/server/services/payroll";

/** Employee view: published payslips with history and PDF download. */
export function MyPayslips() {
    const [page, setPage] = useState(1);
    const [detailId, setDetailId] = useState<string | null>(null);
    const query = useGetMyPayslips(page);
    const detailQuery = useGetMyPayslip(detailId);

    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle>My payslips</CardTitle>
                    <CardDescription>
                        Published payslips for monthly and annual history. Drafts are not shown.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={query.data?.total === 0}
                        emptyTitle="No payslips yet"
                        emptyDescription="When payroll publishes a slip for you, it will appear here."
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Period</TableHead>
                                    <TableHead>Net pay</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="w-40" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((item: PayslipView) => (
                                    <TableRow key={item.id}>
                                        <TableCell className="font-medium">{item.period.label}</TableCell>
                                        <TableCell className="tabular-nums">
                                            {formatMoney(item.net, item.currency)}
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge status={item.status} />
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-wrap gap-2">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => setDetailId(item.id)}
                                                >
                                                    <EyeIcon /> View
                                                </Button>
                                                <a
                                                    href={`/api/payroll/payslips/${item.id}/download`}
                                                    rel="noopener"
                                                    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                                                >
                                                    <DownloadIcon /> PDF
                                                </a>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        {query.data && query.data.totalPages > 1 ? (
                            <CustomPagination
                                page={query.data.page}
                                totalPages={query.data.totalPages}
                                totalItems={query.data.total}
                                pageSize={query.data.pageSize}
                                onPageChange={setPage}
                            />
                        ) : null}
                    </DataWrapper>
                </CardContent>
            </Card>

            <Dialog open={detailId !== null} onOpenChange={(open) => !open && setDetailId(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Payslip</DialogTitle>
                        <DialogDescription>Salary breakup for the selected period.</DialogDescription>
                    </DialogHeader>
                    <DataWrapper
                        isLoading={detailQuery.isLoading}
                        isError={detailQuery.isError}
                        error={detailQuery.error}
                        onRetry={() => void detailQuery.refetch()}
                    >
                        {detailQuery.data ? <PayslipDetail payslip={detailQuery.data} /> : null}
                    </DataWrapper>
                </DialogContent>
            </Dialog>
        </>
    );
}
