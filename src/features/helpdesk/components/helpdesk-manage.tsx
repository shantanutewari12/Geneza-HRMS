"use client";

import Link from "next/link";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { HELPDESK_CATEGORY_LABELS } from "@/features/helpdesk/constants";
import { useAssignHelpdeskTicket, useManageHelpdeskTickets } from "@/features/helpdesk/hooks/use-helpdesk";
import { formatDate } from "@/lib/date";

export function HelpdeskManage() {
    const [page, setPage] = useState(1);
    const query = useManageHelpdeskTickets({ page, pageSize: 10 });
    const assign = useAssignHelpdeskTicket();

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">Helpdesk queue</CardTitle>
                <CardDescription>Assign, progress, and resolve tickets across the company.</CardDescription>
            </CardHeader>
            <CardContent>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={!query.data?.items.length}
                    emptyTitle="No tickets in the queue"
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Title</TableHead>
                                <TableHead>Requester</TableHead>
                                <TableHead>Category</TableHead>
                                <TableHead>Priority</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Opened</TableHead>
                                <TableHead className="w-36" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.items.map((ticket) => (
                                <TableRow key={ticket.id}>
                                    <TableCell className="font-medium">
                                        <Link href={`/helpdesk/${ticket.id}`} className="hover:underline">
                                            {ticket.title}
                                        </Link>
                                    </TableCell>
                                    <TableCell>{ticket.requesterName}</TableCell>
                                    <TableCell>{HELPDESK_CATEGORY_LABELS[ticket.category]}</TableCell>
                                    <TableCell>
                                        <StatusBadge status={ticket.priority} />
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={ticket.status} />
                                    </TableCell>
                                    <TableCell>{formatDate(ticket.createdAt)}</TableCell>
                                    <TableCell>
                                        {!ticket.assigneeUserId ? (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={assign.isPending}
                                                onClick={() =>
                                                    assign.mutate({
                                                        ticketId: ticket.id,
                                                        assignToSelf: true,
                                                    })
                                                }
                                            >
                                                Assign to me
                                            </Button>
                                        ) : (
                                            <span className="text-sm text-muted-foreground">
                                                {ticket.assigneeName ?? "Assigned"}
                                            </span>
                                        )}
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
