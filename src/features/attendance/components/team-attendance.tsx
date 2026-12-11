"use client";

import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataCard } from "@/components/layout/data-card";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { RefreshBtn } from "@/components/layout/refresh-btn";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DayStatusBadge } from "@/features/attendance/components/day-status";
import { useGetRoster } from "@/features/attendance/hooks/use-attendance";
import { formatMinutes } from "@/features/attendance/utils/attendance-rules";
import { getEmployeeFullName } from "@/features/employees/constants";
import { useGetDepartments } from "@/features/organization/hooks/use-organization";
import { formatTime } from "@/lib/date";

const PAGE_SIZE = 15;
const ALL = "all";

type TeamAttendanceProps = { today: string; currentMonth: string };

export function TeamAttendance({ today }: TeamAttendanceProps) {
    const [date, setDate] = useState(today);
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [departmentId, setDepartmentId] = useState(ALL);
    const [page, setPage] = useState(1);

    const departments = useGetDepartments();
    const filters = {
        search: search || undefined,
        departmentId: departmentId === ALL ? undefined : departmentId,
        page,
        pageSize: PAGE_SIZE,
    };
    const roster = useGetRoster({ date, ...filters });

    const departmentItems = [
        { value: ALL, label: "All departments" },
        ...(departments.data ?? []).map((department) => ({ value: department.id, label: department.name })),
    ];

    function reset<T>(setter: (value: T) => void) {
        return (value: T) => {
            setter(value);
            setPage(1);
        };
    }

    const counts = roster.data?.counts;

    return (
        <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <DataCard
                    title="Present"
                    value={counts?.present ?? "–"}
                    description={counts ? `${counts.halfDay} half day · ${counts.onLeave} on leave` : undefined}
                    isLoading={roster.isLoading}
                />
                <DataCard title="Absent" value={counts?.absent ?? "–"} isLoading={roster.isLoading} />
                <DataCard title="Missing clock out" value={counts?.incomplete ?? "–"} isLoading={roster.isLoading} />
                <DataCard title="Late arrivals" value={counts?.late ?? "–"} isLoading={roster.isLoading} />
            </div>

            <Card>
                <CardContent className="space-y-4">
                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium">Daily roster</p>
                            <Button
                                nativeButton={false}
                                variant="outline"
                                size="sm"
                                render={<Link href="/attendance/monthly" />}
                            >
                                Monthly report
                            </Button>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                            <Input
                                type="date"
                                value={date}
                                max={today}
                                aria-label="Day"
                                className="w-full sm:w-44"
                                onChange={(event) => event.target.value && reset(setDate)(event.target.value)}
                            />
                            <form
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    reset(setSearch)(searchInput.trim());
                                }}
                                className="relative w-full sm:w-56"
                            >
                                <SearchIcon
                                    className="absolute top-2.5 left-2.5 size-4 text-muted-foreground"
                                    aria-hidden
                                />
                                <Input
                                    value={searchInput}
                                    onChange={(event) => setSearchInput(event.target.value)}
                                    placeholder="Search name or code"
                                    aria-label="Search employees"
                                    className="pl-8"
                                />
                            </form>
                            <Select
                                value={departmentId}
                                items={departmentItems}
                                onValueChange={(value) => reset(setDepartmentId)(value ?? ALL)}
                            >
                                <SelectTrigger className="w-full sm:w-48" aria-label="Filter by department">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {departmentItems.map((item) => (
                                        <SelectItem key={item.value} value={item.value}>
                                            {item.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <RefreshBtn onRefresh={() => void roster.refetch()} isRefreshing={roster.isFetching} />
                        </div>
                    </div>

                    <DataWrapper
                        isLoading={roster.isLoading}
                        isError={roster.isError}
                        error={roster.error}
                        isEmpty={roster.data?.items.length === 0}
                        emptyTitle="No employees found"
                        emptyDescription="Nobody in your scope matches these filters for that day."
                        onRetry={() => void roster.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Employee</TableHead>
                                    <TableHead className="hidden md:table-cell">Department</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>In</TableHead>
                                    <TableHead>Out</TableHead>
                                    <TableHead className="hidden sm:table-cell">Hours</TableHead>
                                    <TableHead className="hidden lg:table-cell">Notes</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {roster.data?.items.map((row) => {
                                    const name = getEmployeeFullName(row);
                                    return (
                                        <TableRow key={row.id}>
                                            <TableCell>
                                                <div className="flex items-center gap-3">
                                                    <UserAvatar name={name} />
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={`/attendance/employee/${row.id}`}
                                                            className="truncate font-medium hover:underline"
                                                        >
                                                            {name}
                                                        </Link>
                                                        <p className="text-xs text-muted-foreground">
                                                            {row.employeeCode}
                                                        </p>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="hidden md:table-cell">
                                                {row.departmentName ?? "—"}
                                            </TableCell>
                                            <TableCell>
                                                <DayStatusBadge status={row.day.status} />
                                            </TableCell>
                                            <TableCell className="tabular-nums">
                                                {formatTime(row.day.firstIn)}
                                            </TableCell>
                                            <TableCell className="tabular-nums">
                                                {formatTime(row.day.lastOut)}
                                            </TableCell>
                                            <TableCell className="hidden tabular-nums sm:table-cell">
                                                {row.day.workedMinutes > 0 ? formatMinutes(row.day.workedMinutes) : "—"}
                                            </TableCell>
                                            <TableCell className="hidden lg:table-cell">
                                                <span className="flex flex-wrap gap-1">
                                                    {row.day.late ? <Badge variant="outline">Late</Badge> : null}
                                                    {row.day.earlyDeparture ? (
                                                        <Badge variant="outline">Left early</Badge>
                                                    ) : null}
                                                    {row.day.clockedIn ? (
                                                        <Badge variant="outline">Clocked in</Badge>
                                                    ) : null}
                                                </span>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </DataWrapper>

                    {roster.data && roster.data.totalPages > 1 ? (
                        <CustomPagination
                            page={page}
                            totalPages={roster.data.totalPages}
                            totalItems={roster.data.total}
                            pageSize={PAGE_SIZE}
                            onPageChange={setPage}
                        />
                    ) : null}
                </CardContent>
            </Card>
        </div>
    );
}
