"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataCard } from "@/components/layout/data-card";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { istDateKey, monthKeyOf } from "@/features/attendance/utils/ist";
import {
    useExportAttendanceSummaryCsv,
    useGetAttendanceSummaryReport,
    useGetEmployeeDistributionReport,
    useGetLeaveSummaryReport,
    useGetPayrollRecordsReport,
    useGetTimesheetSummaryReport,
} from "@/features/reports/hooks/use-reports";

type ReportsHubProps = {
    canViewReports: boolean;
    canViewDistribution: boolean;
    canViewPayroll: boolean;
};

export function ReportsHub({ canViewReports, canViewDistribution, canViewPayroll }: ReportsHubProps) {
    const defaultTab = canViewReports ? "attendance" : canViewDistribution ? "distribution" : "payroll";
    const [tab, setTab] = useState(defaultTab);
    const [month, setMonth] = useState(monthKeyOf(istDateKey(new Date())));
    const [page, setPage] = useState(1);

    const attendance = useGetAttendanceSummaryReport(
        { month, page, pageSize: 15 },
        canViewReports && tab === "attendance",
    );
    const leave = useGetLeaveSummaryReport({ month }, canViewReports && tab === "leave");
    const timesheets = useGetTimesheetSummaryReport({}, canViewReports && tab === "timesheet");
    const distribution = useGetEmployeeDistributionReport({}, canViewDistribution && tab === "distribution");
    const payroll = useGetPayrollRecordsReport({}, canViewPayroll && tab === "payroll");
    const exportCsv = useExportAttendanceSummaryCsv();

    const chartData = useMemo(
        () =>
            (distribution.data?.byDepartment ?? []).map((row) => ({
                name: row.departmentName.length > 14 ? `${row.departmentName.slice(0, 14)}…` : row.departmentName,
                count: row.count,
            })),
        [distribution.data],
    );

    return (
        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
            <TabsList>
                {canViewReports ? <TabsTrigger value="attendance">Attendance</TabsTrigger> : null}
                {canViewReports ? <TabsTrigger value="leave">Leave</TabsTrigger> : null}
                {canViewReports ? <TabsTrigger value="timesheet">Timesheets</TabsTrigger> : null}
                {canViewDistribution ? <TabsTrigger value="distribution">Employees</TabsTrigger> : null}
                {canViewPayroll ? <TabsTrigger value="payroll">Payroll</TabsTrigger> : null}
            </TabsList>

            {canViewReports ? (
                <TabsContent value="attendance" className="space-y-4">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="space-y-1">
                            <label className="text-xs text-muted-foreground" htmlFor="report-month">
                                Month
                            </label>
                            <Input
                                id="report-month"
                                type="month"
                                value={month}
                                onChange={(event) => {
                                    setMonth(event.target.value);
                                    setPage(1);
                                }}
                                className="w-44"
                            />
                        </div>
                        <Button
                            variant="outline"
                            disabled={exportCsv.isPending}
                            onClick={() => exportCsv.mutate({ month })}
                        >
                            Export CSV
                        </Button>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard
                            title="Present (eq.)"
                            value={attendance.data?.totals.present.toFixed(1) ?? "—"}
                            isLoading={attendance.isLoading}
                        />
                        <DataCard
                            title="Absent"
                            value={attendance.data?.totals.absent ?? "—"}
                            isLoading={attendance.isLoading}
                        />
                        <DataCard
                            title="Late"
                            value={attendance.data?.totals.late ?? "—"}
                            isLoading={attendance.isLoading}
                        />
                        <DataCard
                            title="On leave"
                            value={attendance.data?.totals.onLeave ?? "—"}
                            isLoading={attendance.isLoading}
                        />
                    </div>
                    <Card>
                        <CardContent className="pt-4">
                            <DataWrapper
                                isLoading={attendance.isLoading}
                                isError={attendance.isError}
                                error={attendance.error}
                                isEmpty={(attendance.data?.items.length ?? 0) === 0}
                                emptyTitle="No attendance rows"
                                onRetry={() => void attendance.refetch()}
                            >
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Employee</TableHead>
                                            <TableHead>Department</TableHead>
                                            <TableHead className="text-right">Present</TableHead>
                                            <TableHead className="text-right">Absent</TableHead>
                                            <TableHead className="text-right">Late</TableHead>
                                            <TableHead className="text-right">Leave</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {attendance.data?.items.map((row) => (
                                            <TableRow key={row.id}>
                                                <TableCell>
                                                    <p className="font-medium">{row.name}</p>
                                                    <p className="text-xs text-muted-foreground">{row.employeeCode}</p>
                                                </TableCell>
                                                <TableCell>{row.departmentName ?? "—"}</TableCell>
                                                <TableCell className="text-right tabular-nums">{row.present}</TableCell>
                                                <TableCell className="text-right tabular-nums">{row.absent}</TableCell>
                                                <TableCell className="text-right tabular-nums">{row.late}</TableCell>
                                                <TableCell className="text-right tabular-nums">{row.onLeave}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                                <CustomPagination
                                    page={page}
                                    totalPages={attendance.data?.totalPages ?? 1}
                                    onPageChange={setPage}
                                />
                            </DataWrapper>
                        </CardContent>
                    </Card>
                </TabsContent>
            ) : null}

            {canViewReports ? (
                <TabsContent value="leave" className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard
                            title="Requests"
                            value={leave.data?.totalRequests ?? "—"}
                            isLoading={leave.isLoading}
                        />
                        <DataCard
                            title="Days"
                            value={leave.data?.totalDays.toFixed(1) ?? "—"}
                            isLoading={leave.isLoading}
                        />
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">By status</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <DataWrapper
                                    isLoading={leave.isLoading}
                                    isError={leave.isError}
                                    error={leave.error}
                                    isEmpty={(leave.data?.byStatus.length ?? 0) === 0}
                                    emptyTitle="No leave in range"
                                    onRetry={() => void leave.refetch()}
                                >
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Status</TableHead>
                                                <TableHead className="text-right">Count</TableHead>
                                                <TableHead className="text-right">Days</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {leave.data?.byStatus.map((row) => (
                                                <TableRow key={row.status}>
                                                    <TableCell>
                                                        <StatusBadge status={row.status} />
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums">
                                                        {row.count}
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums">
                                                        {row.days}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </DataWrapper>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">By type</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Type</TableHead>
                                            <TableHead className="text-right">Count</TableHead>
                                            <TableHead className="text-right">Days</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {leave.data?.byType.map((row) => (
                                            <TableRow key={row.leaveTypeId}>
                                                <TableCell>{row.leaveTypeName}</TableCell>
                                                <TableCell className="text-right tabular-nums">{row.count}</TableCell>
                                                <TableCell className="text-right tabular-nums">{row.days}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>
            ) : null}

            {canViewReports ? (
                <TabsContent value="timesheet" className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard
                            title="Submitted"
                            value={timesheets.data?.submitted ?? "—"}
                            isLoading={timesheets.isLoading}
                        />
                        <DataCard
                            title="Approved"
                            value={timesheets.data?.approved ?? "—"}
                            isLoading={timesheets.isLoading}
                        />
                        <DataCard
                            title="Rejected"
                            value={timesheets.data?.rejected ?? "—"}
                            isLoading={timesheets.isLoading}
                        />
                        <DataCard
                            title="Missing"
                            value={timesheets.data?.missing ?? "—"}
                            isLoading={timesheets.isLoading}
                        />
                    </div>
                    <Card>
                        <CardContent className="pt-4">
                            <DataWrapper
                                isLoading={timesheets.isLoading}
                                isError={timesheets.isError}
                                error={timesheets.error}
                                isEmpty={(timesheets.data?.rows.length ?? 0) === 0}
                                emptyTitle="No open timesheet periods"
                                onRetry={() => void timesheets.refetch()}
                            >
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Employee</TableHead>
                                            <TableHead>Period</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="text-right">Minutes</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {timesheets.data?.rows.slice(0, 40).map((row) => (
                                            <TableRow key={`${row.employeeId}-${row.periodLabel}`}>
                                                <TableCell>
                                                    <p className="font-medium">{row.name}</p>
                                                    <p className="text-xs text-muted-foreground">{row.employeeCode}</p>
                                                </TableCell>
                                                <TableCell>{row.periodLabel}</TableCell>
                                                <TableCell>{row.statusLabel}</TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {row.totalMinutes}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </DataWrapper>
                        </CardContent>
                    </Card>
                </TabsContent>
            ) : null}

            {canViewDistribution ? (
                <TabsContent value="distribution" className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard
                            title="Headcount"
                            value={distribution.data?.total ?? "—"}
                            isLoading={distribution.isLoading}
                        />
                        {distribution.data?.byStatus.map((row) => (
                            <DataCard key={row.status} title={row.label} value={row.count} />
                        ))}
                    </div>
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">By department</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {chartData.length > 0 ? (
                                <div className="h-64 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={chartData}>
                                            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                                            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                                            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                                            <Tooltip />
                                            <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : null}
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Department</TableHead>
                                        <TableHead className="text-right">Employees</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {distribution.data?.byDepartment.map((row) => (
                                        <TableRow key={row.departmentId ?? row.departmentName}>
                                            <TableCell>{row.departmentName}</TableCell>
                                            <TableCell className="text-right tabular-nums">{row.count}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            ) : null}

            {canViewPayroll ? (
                <TabsContent value="payroll" className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <DataCard
                            title="Period"
                            value={payroll.data?.period?.label ?? "—"}
                            description={payroll.data?.period?.status}
                            isLoading={payroll.isLoading}
                        />
                        <DataCard title="Draft" value={payroll.data?.draft ?? "—"} isLoading={payroll.isLoading} />
                        <DataCard
                            title="Published"
                            value={payroll.data?.published ?? "—"}
                            isLoading={payroll.isLoading}
                        />
                    </div>
                    <Card>
                        <CardContent className="pt-4">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Employee</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Net</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {payroll.data?.items.map((row) => (
                                        <TableRow key={row.id}>
                                            <TableCell>
                                                <p className="font-medium">{row.employeeName}</p>
                                                <p className="text-xs text-muted-foreground">{row.employeeCode}</p>
                                            </TableCell>
                                            <TableCell>
                                                <StatusBadge status={row.status} />
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {row.net.toLocaleString("en-IN")}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            ) : null}
        </Tabs>
    );
}
