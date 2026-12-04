"use client";

import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ASSET_CATEGORY_LABELS } from "@/features/assets/constants";
import { useMyAssets } from "@/features/assets/hooks/use-assets";
import { formatDate } from "@/lib/date";

export function MyAssets() {
    const [page, setPage] = useState(1);
    const query = useMyAssets({ page, pageSize: 10 });

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">My assets</CardTitle>
                <CardDescription>Equipment currently or previously assigned to you.</CardDescription>
            </CardHeader>
            <CardContent>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={!query.data?.items.length}
                    emptyTitle="No assets assigned"
                    emptyDescription="When IT assigns a laptop or accessory, it will show up here."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tag</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Category</TableHead>
                                <TableHead>Assigned</TableHead>
                                <TableHead>Returned</TableHead>
                                <TableHead>Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.items.map((item) => (
                                <TableRow key={item.assignmentId}>
                                    <TableCell className="font-medium">{item.assetTag}</TableCell>
                                    <TableCell>{item.name}</TableCell>
                                    <TableCell>{ASSET_CATEGORY_LABELS[item.category]}</TableCell>
                                    <TableCell>{formatDate(item.assignedAt)}</TableCell>
                                    <TableCell>{item.returnedAt ? formatDate(item.returnedAt) : "—"}</TableCell>
                                    <TableCell>
                                        <StatusBadge status={item.isCurrent ? "ASSIGNED" : "RETURNED"} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <CustomPagination page={page} totalPages={query.data?.totalPages ?? 1} onPageChange={setPage} />
                </DataWrapper>
            </CardContent>
        </Card>
    );
}
