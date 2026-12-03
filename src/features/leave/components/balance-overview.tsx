"use client";

import { FilePenLineIcon, PlaneIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdjustBalanceDialog, RecordLeaveDialog, type HrTarget } from "@/features/leave/components/hr-dialogs";
import { useGetBalanceOverview } from "@/features/leave/hooks/use-leave";

type BalanceOverviewProps = {
    currentYear: number;
    /** HR: add actions to record leave and adjust a balance. */
    canManage: boolean;
};

/** Everyone in the caller's scope with what is left of each leave type. */
export function BalanceOverview({ currentYear, canManage }: BalanceOverviewProps) {
    const [year, setYear] = useState(currentYear);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [recording, setRecording] = useState<HrTarget | null>(null);
    const [adjusting, setAdjusting] = useState<HrTarget | null>(null);
    const query = useGetBalanceOverview({ year, search: search.trim() || undefined, page, pageSize: 10 });
    const data = query.data;

    const years = [currentYear - 1, currentYear, currentYear + 1].map((value) => ({
        value: String(value),
        label: String(value),
    }));

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative sm:max-w-xs sm:flex-1">
                        <SearchIcon
                            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden
                        />
                        <Input
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPage(1);
                            }}
                            placeholder="Search by name or code"
                            aria-label="Search employees"
                            className="pl-8"
                        />
                    </div>
                    <Select
                        value={String(year)}
                        items={years}
                        onValueChange={(value) => {
                            setYear(Number(value));
                            setPage(1);
                        }}
                    >
                        <SelectTrigger className="w-full sm:w-32" aria-label="Year">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {years.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                    {item.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle="No employees found"
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Employee</TableHead>
                                <TableHead>Balance ({year})</TableHead>
                                {canManage ? <TableHead className="w-24" /> : null}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.items.map((item) => {
                                const target: HrTarget = {
                                    employeeId: item.id,
                                    name: item.name,
                                    balances: item.balances,
                                    year,
                                };
                                return (
                                    <TableRow key={item.id}>
                                        <TableCell>
                                            <p className="font-medium">{item.name}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {item.employeeCode}
                                                {item.departmentName ? ` · ${item.departmentName}` : ""}
                                            </p>
                                        </TableCell>
                                        <TableCell className="whitespace-normal">
                                            {item.balances.length === 0 ? (
                                                <span className="text-sm text-muted-foreground">No leave types</span>
                                            ) : (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {item.balances.map((balance) => (
                                                        <Badge
                                                            key={balance.leaveTypeId}
                                                            variant="secondary"
                                                            className="tabular-nums"
                                                            title={`${balance.name}: ${balance.used} used, ${balance.pending} pending`}
                                                        >
                                                            {balance.code}{" "}
                                                            {balance.unlimited
                                                                ? `${balance.used} taken`
                                                                : `${balance.available}/${balance.total}`}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            )}
                                        </TableCell>
                                        {canManage ? (
                                            <TableCell>
                                                <div className="flex justify-end gap-1">
                                                    <Button
                                                        size="icon-sm"
                                                        variant="outline"
                                                        aria-label={`Record leave for ${item.name}`}
                                                        title="Record leave"
                                                        onClick={() => setRecording(target)}
                                                    >
                                                        <PlaneIcon />
                                                    </Button>
                                                    <Button
                                                        size="icon-sm"
                                                        variant="outline"
                                                        aria-label={`Adjust ${item.name}'s balance`}
                                                        title="Adjust balance"
                                                        onClick={() => setAdjusting(target)}
                                                    >
                                                        <SlidersHorizontalIcon />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        ) : null}
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                    {data && data.totalPages > 1 ? (
                        <CustomPagination
                            page={page}
                            totalPages={data.totalPages}
                            totalItems={data.total}
                            pageSize={10}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
                {canManage ? (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <FilePenLineIcon className="size-3.5" aria-hidden /> Recording leave and adjusting a balance
                        both leave an audit trail. You cannot change your own.
                    </p>
                ) : null}
            </CardContent>
            {canManage ? (
                <>
                    <RecordLeaveDialog target={recording} onClose={() => setRecording(null)} />
                    <AdjustBalanceDialog target={adjusting} onClose={() => setAdjusting(null)} />
                </>
            ) : null}
        </Card>
    );
}
