"use client";

import { EyeIcon } from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { RefreshBtn } from "@/components/layout/refresh-btn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AUDIT_ACTION_LABELS, AUDIT_ACTIONS, type AuditAction } from "@/features/audit/constants";
import { useGetAuditLogs } from "@/features/audit/hooks/use-audit-logs";
import { formatDateTime } from "@/lib/date";

const PAGE_SIZE = 15;
const ALL = "all";
const FILTER_ITEMS = [
    { value: ALL, label: "All actions" },
    ...AUDIT_ACTIONS.map((action) => ({ value: action, label: AUDIT_ACTION_LABELS[action] })),
];

type LogRow = NonNullable<ReturnType<typeof useGetAuditLogs>["data"]>["items"][number];

const labelFor = (action: string) => AUDIT_ACTION_LABELS[action as AuditAction] ?? action;

export function AuditLogsTable() {
    const [page, setPage] = useState(1);
    const [action, setAction] = useState<string>(ALL);
    const [selected, setSelected] = useState<LogRow | null>(null);

    const query = useGetAuditLogs({
        page,
        pageSize: PAGE_SIZE,
        action: action === ALL ? undefined : (action as AuditAction),
    });
    const data = query.data;

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <Select
                        value={action}
                        items={FILTER_ITEMS}
                        onValueChange={(value) => {
                            setAction(value ?? ALL);
                            setPage(1);
                        }}
                    >
                        <SelectTrigger className="w-full sm:w-56" aria-label="Filter by action">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {FILTER_ITEMS.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                    {item.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <RefreshBtn onRefresh={() => void query.refetch()} isRefreshing={query.isFetching} />
                </div>

                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle="No audit events"
                    onRetry={() => void query.refetch()}
                >
                    <div className="hidden md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>When (IST)</TableHead>
                                    <TableHead>Actor</TableHead>
                                    <TableHead>Action</TableHead>
                                    <TableHead>Entity</TableHead>
                                    <TableHead className="text-right">Details</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data?.items.map((row) => (
                                    <TableRow key={row.id}>
                                        <TableCell className="whitespace-nowrap">
                                            {formatDateTime(row.createdAt)}
                                        </TableCell>
                                        <TableCell>
                                            {row.actorName ?? <span className="text-muted-foreground">System</span>}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline">{labelFor(row.action)}</Badge>
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {row.entityType}
                                            {row.entityId ? ` · ${row.entityId.slice(0, 8)}` : ""}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="sm" onClick={() => setSelected(row)}>
                                                <EyeIcon /> View
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>

                    <ul className="space-y-3 md:hidden">
                        {data?.items.map((row) => (
                            <li key={row.id} className="space-y-2 rounded-lg border p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <Badge variant="outline">{labelFor(row.action)}</Badge>
                                    <span className="text-xs text-muted-foreground">
                                        {formatDateTime(row.createdAt)}
                                    </span>
                                </div>
                                <p className="text-sm">{row.actorName ?? "System"}</p>
                                <Button variant="outline" size="sm" onClick={() => setSelected(row)}>
                                    <EyeIcon /> Details
                                </Button>
                            </li>
                        ))}
                    </ul>

                    {data ? (
                        <CustomPagination
                            page={data.page}
                            totalPages={data.totalPages}
                            totalItems={data.total}
                            pageSize={data.pageSize}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>

            <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
                <DialogContent className="sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>{selected ? labelFor(selected.action) : ""}</DialogTitle>
                        <DialogDescription>
                            {selected
                                ? `${formatDateTime(selected.createdAt)} · ${selected.actorName ?? "System"}`
                                : ""}
                        </DialogDescription>
                    </DialogHeader>
                    {selected ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                            <JsonBlock title="Before" value={selected.before} />
                            <JsonBlock title="After" value={selected.after} />
                            {selected.context ? (
                                <div className="sm:col-span-2">
                                    <JsonBlock title="Context" value={selected.context} />
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </DialogContent>
            </Dialog>
        </Card>
    );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
    return (
        <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase">{title}</p>
            <pre className="max-h-60 overflow-auto rounded-md bg-muted p-2 text-xs">
                {value ? JSON.stringify(value, null, 2) : "—"}
            </pre>
        </div>
    );
}
