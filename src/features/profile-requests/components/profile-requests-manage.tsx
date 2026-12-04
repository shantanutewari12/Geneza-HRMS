"use client";

import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    useApproveProfileChange,
    useListProfileRequestsManage,
    useRejectProfileChange,
} from "@/features/profile-requests/hooks/use-profile-requests";
import { formatDate } from "@/lib/date";

export function ProfileRequestsManage() {
    const [page, setPage] = useState(1);
    const [notes, setNotes] = useState<Record<string, string>>({});
    const query = useListProfileRequestsManage({ page, pageSize: 10, status: "PENDING" });
    const approve = useApproveProfileChange();
    const reject = useRejectProfileChange();

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">Pending profile changes</CardTitle>
                <CardDescription>Approve to apply the new values to the employee record.</CardDescription>
            </CardHeader>
            <CardContent>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={!query.data?.items.length}
                    emptyTitle="No pending requests"
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Employee</TableHead>
                                <TableHead>Changes</TableHead>
                                <TableHead>Note</TableHead>
                                <TableHead>Submitted</TableHead>
                                <TableHead className="w-56" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.items.map((request) => (
                                <TableRow key={request.id}>
                                    <TableCell>
                                        <div className="font-medium">{request.employeeName}</div>
                                        <div className="text-xs text-muted-foreground">{request.employeeCode}</div>
                                    </TableCell>
                                    <TableCell>
                                        <ul className="space-y-0.5 text-sm">
                                            {request.changeLabels.map((change) => (
                                                <li key={change.field}>
                                                    <span className="text-muted-foreground">{change.label}:</span>{" "}
                                                    {change.value || "—"}
                                                </li>
                                            ))}
                                        </ul>
                                    </TableCell>
                                    <TableCell className="max-w-[12rem] text-sm text-muted-foreground">
                                        {request.note || "—"}
                                    </TableCell>
                                    <TableCell>{formatDate(request.createdAt)}</TableCell>
                                    <TableCell>
                                        <div className="space-y-2">
                                            <Input
                                                placeholder="Decision note"
                                                value={notes[request.id] ?? ""}
                                                onChange={(event) =>
                                                    setNotes((current) => ({
                                                        ...current,
                                                        [request.id]: event.target.value,
                                                    }))
                                                }
                                            />
                                            <div className="flex gap-2">
                                                <Button
                                                    size="sm"
                                                    disabled={approve.isPending}
                                                    onClick={() =>
                                                        approve.mutate({
                                                            requestId: request.id,
                                                            decisionNote: notes[request.id]?.trim() || null,
                                                        })
                                                    }
                                                >
                                                    Approve
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={reject.isPending}
                                                    onClick={() =>
                                                        reject.mutate({
                                                            requestId: request.id,
                                                            decisionNote: notes[request.id]?.trim() || null,
                                                        })
                                                    }
                                                >
                                                    Reject
                                                </Button>
                                            </div>
                                            <StatusBadge status={request.status} />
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
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>
        </Card>
    );
}
