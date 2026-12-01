"use client";

import { PlusIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { RefreshBtn } from "@/components/layout/refresh-btn";
import { StatusBadge } from "@/components/layout/status-badge";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmployeeFormSheet } from "@/features/employees/components/employee-form-sheet";
import { EMPLOYEE_STATUS_LABELS, EMPLOYEE_STATUSES, getEmployeeFullName } from "@/features/employees/constants";
import type { EmployeeStatus } from "@/features/employees/constants";
import { useGetDirectory } from "@/features/employees/hooks/use-employees";
import { useGetDepartments } from "@/features/organization/hooks/use-organization";

const PAGE_SIZE = 10;
const ALL = "all";

type Row = NonNullable<ReturnType<typeof useGetDirectory>["data"]>["items"][number];

type EmployeeDirectoryProps = {
    /** HR: can add employees and sees leavers. */
    canManage: boolean;
    /** Show the "people I can open" filter (managers, leads, department heads). */
    canFilterAccessible: boolean;
};

export function EmployeeDirectory({ canManage, canFilterAccessible }: EmployeeDirectoryProps) {
    const [page, setPage] = useState(1);
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [departmentId, setDepartmentId] = useState(ALL);
    const [status, setStatus] = useState(ALL);
    const [accessibleOnly, setAccessibleOnly] = useState(false);
    const [creating, setCreating] = useState(false);

    const departments = useGetDepartments();
    const query = useGetDirectory({
        page,
        pageSize: PAGE_SIZE,
        search: search || undefined,
        departmentId: departmentId === ALL ? undefined : departmentId,
        status: status === ALL ? undefined : (status as EmployeeStatus),
        accessibleOnly: accessibleOnly || undefined,
    });
    const data = query.data;

    const departmentItems = [
        { value: ALL, label: "All departments" },
        ...(departments.data ?? []).map((department) => ({ value: department.id, label: department.name })),
    ];
    const statusItems = [
        { value: ALL, label: "All statuses" },
        ...EMPLOYEE_STATUSES.map((value) => ({ value, label: EMPLOYEE_STATUS_LABELS[value] })),
    ];

    function submitSearch(event: React.FormEvent) {
        event.preventDefault();
        setPage(1);
        setSearch(searchInput.trim());
    }

    const nameCell = (row: Row) => {
        const name = getEmployeeFullName(row);
        return (
            <div className="flex items-center gap-3">
                <UserAvatar name={name} />
                <div className="min-w-0">
                    {row.canViewProfile ? (
                        <Link href={`/employees/${row.id}`} className="truncate font-medium hover:underline">
                            {name}
                        </Link>
                    ) : (
                        <p className="truncate font-medium">{name}</p>
                    )}
                    <p className="truncate text-xs text-muted-foreground">{row.workEmail}</p>
                </div>
            </div>
        );
    };

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                        <form onSubmit={submitSearch} className="relative w-full sm:max-w-xs">
                            <SearchIcon
                                className="absolute top-2.5 left-2.5 size-4 text-muted-foreground"
                                aria-hidden
                            />
                            <Input
                                value={searchInput}
                                onChange={(event) => setSearchInput(event.target.value)}
                                placeholder="Search name, code or email"
                                aria-label="Search employees"
                                className="pl-8"
                            />
                        </form>
                        <Select
                            value={departmentId}
                            items={departmentItems}
                            onValueChange={(value) => {
                                setDepartmentId(value ?? ALL);
                                setPage(1);
                            }}
                        >
                            <SelectTrigger className="w-full sm:w-52" aria-label="Filter by department">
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
                        {canManage ? (
                            <Select
                                value={status}
                                items={statusItems}
                                onValueChange={(value) => {
                                    setStatus(value ?? ALL);
                                    setPage(1);
                                }}
                            >
                                <SelectTrigger className="w-full sm:w-40" aria-label="Filter by status">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {statusItems.map((item) => (
                                        <SelectItem key={item.value} value={item.value}>
                                            {item.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : null}
                        {canFilterAccessible ? (
                            <label className="flex items-center gap-2 text-sm whitespace-nowrap">
                                <Checkbox
                                    checked={accessibleOnly}
                                    onCheckedChange={(checked) => {
                                        setAccessibleOnly(checked === true);
                                        setPage(1);
                                    }}
                                />
                                My team and department
                            </label>
                        ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                        <RefreshBtn onRefresh={() => void query.refetch()} isRefreshing={query.isFetching} />
                        {canManage ? (
                            <Button onClick={() => setCreating(true)}>
                                <PlusIcon /> Add employee
                            </Button>
                        ) : null}
                    </div>
                </div>

                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle="No employees found"
                    emptyDescription={search || departmentId !== ALL ? "Try different filters." : undefined}
                    onRetry={() => void query.refetch()}
                >
                    {/* Table on desktop */}
                    <div className="hidden md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Employee</TableHead>
                                    <TableHead>Code</TableHead>
                                    <TableHead>Department</TableHead>
                                    <TableHead>Designation</TableHead>
                                    <TableHead>Reports to</TableHead>
                                    <TableHead>Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data?.items.map((row) => (
                                    <TableRow key={row.id}>
                                        <TableCell>{nameCell(row)}</TableCell>
                                        <TableCell className="text-muted-foreground">{row.employeeCode}</TableCell>
                                        <TableCell>{row.departmentName ?? "-"}</TableCell>
                                        <TableCell>{row.designationName ?? "-"}</TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {row.managerName ?? "-"}
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge status={row.status} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>

                    {/* Cards on mobile */}
                    <ul className="space-y-3 md:hidden">
                        {data?.items.map((row) => (
                            <li key={row.id} className="space-y-2 rounded-lg border p-3">
                                <div className="flex items-start justify-between gap-2">
                                    {nameCell(row)}
                                    <StatusBadge status={row.status} />
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {row.employeeCode} · {row.designationName ?? "-"} · {row.departmentName ?? "-"}
                                </p>
                                {row.managerName ? (
                                    <p className="text-xs text-muted-foreground">Reports to {row.managerName}</p>
                                ) : null}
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

            {canManage ? <EmployeeFormSheet open={creating} onClose={() => setCreating(false)} /> : null}
        </Card>
    );
}
