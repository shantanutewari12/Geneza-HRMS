"use client";

import {
    CalendarDaysIcon,
    ChevronDownIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    DownloadIcon,
    FilterIcon,
    MoreHorizontalIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CorrectionRequestDialog } from "@/features/attendance/components/correction-request-dialog";
import { DayDetailsPanel } from "@/features/attendance/components/day-details-panel";
import {
    useExportMonthlyAttendance,
    useGetMonth,
    useGetMonthlyReport,
} from "@/features/attendance/hooks/use-attendance";
import { formatMinutes } from "@/features/attendance/utils/attendance-rules";
import { addDays, istWeekday, monthRange, shiftMonth } from "@/features/attendance/utils/ist";
import {
    MATRIX_CODE_LABELS,
    MATRIX_LEGEND,
    MATRIX_TONE,
    type MatrixCode,
} from "@/features/attendance/utils/matrix-status";
import { getEmployeeFullName } from "@/features/employees/constants";
import { useGetDepartments, useGetDesignations } from "@/features/organization/hooks/use-organization";
import { formatDateKey, formatTime } from "@/lib/date";
import { cn } from "@/lib/utils";
import type { ReportDayCell, ReportItem } from "@/server/services/attendance";

/** Bulk import is not implemented — keep Import/Template hidden. */
const SHOW_ATTENDANCE_IMPORT = false;

const ALL = "all";
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const PAGE_SIZES = [10, 25, 50] as const;

const AVATAR_TONES = [
    "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
    "bg-sky-500/15 text-sky-800 dark:text-sky-300",
    "bg-orange-500/15 text-orange-800 dark:text-orange-300",
    "bg-indigo-500/15 text-indigo-800 dark:text-indigo-300",
    "bg-rose-500/15 text-rose-800 dark:text-rose-300",
    "bg-teal-500/15 text-teal-800 dark:text-teal-300",
] as const;

function avatarTone(name: string) {
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) hash = (hash + name.charCodeAt(i) * (i + 1)) % AVATAR_TONES.length;
    return AVATAR_TONES[hash] ?? AVATAR_TONES[0];
}

function daysOfMonth(from: string, to: string): string[] {
    const keys: string[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) keys.push(date);
    return keys;
}

function cellTooltip(day: ReportDayCell) {
    const status = MATRIX_CODE_LABELS[day.code];
    if (day.code === "-" || day.code === "NA") return status;
    const parts = [status];
    if (day.firstIn) parts.push(`In ${formatTime(day.firstIn)}`);
    if (day.lastOut) parts.push(`Out ${formatTime(day.lastOut)}`);
    if (day.workedMinutes > 0) parts.push(formatMinutes(day.workedMinutes));
    return parts.join(" · ");
}

type MonthlyAttendanceReportProps = {
    today: string;
    currentMonth: string;
    /** When true, omit the page-level title (parent hub already provides it). */
    embedded?: boolean;
};

export function MonthlyAttendanceReport({ today, currentMonth, embedded = false }: MonthlyAttendanceReportProps) {
    const [view, setView] = useState<"detail" | "summary">("detail");
    const [month, setMonth] = useState(currentMonth);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(10);
    const [filterOpen, setFilterOpen] = useState(false);
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [departmentId, setDepartmentId] = useState(ALL);
    const [designationId, setDesignationId] = useState(ALL);
    const [employeeStatus, setEmployeeStatus] = useState<typeof ALL | "ACTIVE" | "EXITED">(ALL);
    const [attendanceStatus, setAttendanceStatus] = useState<typeof ALL | MatrixCode>(ALL);
    const [selected, setSelected] = useState<{ employeeId: string; date: string } | null>(null);
    const [correctionDay, setCorrectionDay] = useState<string | null>(null);

    const departments = useGetDepartments();
    const designations = useGetDesignations();
    const exportCsv = useExportMonthlyAttendance();

    const filters = {
        month,
        search: search || undefined,
        departmentId: departmentId === ALL ? undefined : departmentId,
        designationId: designationId === ALL ? undefined : designationId,
        employeeStatus: employeeStatus === ALL ? undefined : employeeStatus,
        attendanceStatus: attendanceStatus === ALL ? undefined : attendanceStatus,
        page,
        pageSize,
    };

    const report = useGetMonthlyReport(filters);
    const dayQuery = useGetMonth({ month, employeeId: selected?.employeeId }, Boolean(selected?.employeeId));

    const { from, to } = useMemo(() => monthRange(month), [month]);
    const dayKeys = useMemo(() => daysOfMonth(from, to), [from, to]);

    const activeFilterCount = [
        search,
        departmentId !== ALL,
        designationId !== ALL,
        employeeStatus !== ALL,
        attendanceStatus !== ALL,
    ].filter(Boolean).length;

    const nextMonth = shiftMonth(month, 1);
    const canGoNext = nextMonth <= currentMonth;
    const monthLabel = formatDateKey(`${month}-01`, "MMMM yyyy");

    const exportPayload = {
        month,
        search: filters.search,
        departmentId: filters.departmentId,
        designationId: filters.designationId,
        employeeStatus: filters.employeeStatus,
        attendanceStatus: filters.attendanceStatus,
    };

    function resetPage<T>(setter: (value: T) => void) {
        return (value: T) => {
            setter(value);
            setPage(1);
        };
    }

    function applyFilters() {
        setSearch(searchInput.trim());
        setPage(1);
        setFilterOpen(false);
    }

    function clearFilters() {
        setSearchInput("");
        setSearch("");
        setDepartmentId(ALL);
        setDesignationId(ALL);
        setEmployeeStatus(ALL);
        setAttendanceStatus(ALL);
        setPage(1);
    }

    const departmentItems = [
        { value: ALL, label: "All departments" },
        ...(departments.data ?? []).map((d) => ({ value: d.id, label: d.name })),
    ];
    const designationItems = [
        { value: ALL, label: "All designations" },
        ...(designations.data ?? []).map((d) => ({ value: d.id, label: d.name })),
    ];
    const statusItems = [
        { value: ALL, label: "All statuses" },
        { value: "ACTIVE", label: "Active" },
        { value: "EXITED", label: "Exited" },
    ];
    const attendanceItems = [
        { value: ALL, label: "All attendance" },
        ...MATRIX_LEGEND.map((item) => ({ value: item.code, label: `${item.code} · ${item.label}` })),
    ];

    const selectedDay =
        selected && dayQuery.data ? (dayQuery.data.days.find((day) => day.date === selected.date) ?? null) : null;
    const canRequestCorrection =
        dayQuery.data?.employee.isSelf === true && selectedDay !== null && selectedDay.date < today;

    const actionButtons = (
        <>
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setFilterOpen(true)}>
                <FilterIcon className="size-4" aria-hidden />
                Filter
                {activeFilterCount > 0 ? (
                    <Badge variant="secondary" className="ml-1 size-5 justify-center rounded-full p-0 text-[0.65rem]">
                        {activeFilterCount}
                    </Badge>
                ) : null}
            </Button>
            <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-primary"
                disabled={exportCsv.isPending}
                onClick={() => exportCsv.mutate(exportPayload)}
            >
                <DownloadIcon className="size-4" aria-hidden />
                Attendance Export
            </Button>
            {SHOW_ATTENDANCE_IMPORT ? (
                <>
                    <Button type="button" variant="outline" size="sm" className="gap-1.5 text-emerald-700">
                        Import
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="gap-1.5 text-violet-700">
                        Template
                    </Button>
                </>
            ) : null}
        </>
    );

    return (
        <TooltipProvider>
            <div className="space-y-4">
                <Card className="shadow-sm">
                    <CardContent className="flex flex-col gap-4 pt-6 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 space-y-3">
                            {embedded ? null : (
                                <div className="flex items-start gap-3">
                                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <CalendarDaysIcon className="size-5" aria-hidden />
                                    </div>
                                    <div className="min-w-0">
                                        <h1 className="text-xl font-semibold tracking-tight">Attendance Report</h1>
                                        <p className="text-sm text-muted-foreground">
                                            Monthly attendance tracking and analysis for your scope
                                        </p>
                                    </div>
                                </div>
                            )}
                            <div
                                role="tablist"
                                aria-label="Report view"
                                className="inline-flex rounded-full bg-muted p-1"
                            >
                                {(["summary", "detail"] as const).map((option) => (
                                    <button
                                        key={option}
                                        type="button"
                                        role="tab"
                                        aria-selected={view === option}
                                        className={cn(
                                            "rounded-full px-3 py-1.5 text-sm font-medium capitalize transition-colors",
                                            view === option
                                                ? "bg-background text-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground",
                                        )}
                                        onClick={() => setView(option)}
                                    >
                                        {option}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex w-full min-w-0 flex-col items-stretch gap-2 sm:w-auto sm:items-end">
                            <div className="flex w-full items-center gap-1 sm:w-auto">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    className="shrink-0"
                                    aria-label="Previous month"
                                    onClick={() => {
                                        setMonth((m) => shiftMonth(m, -1));
                                        setPage(1);
                                    }}
                                >
                                    <ChevronLeftIcon className="size-4" />
                                </Button>
                                <label className="relative inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border bg-background px-2 py-1.5 text-sm font-medium sm:min-w-40 sm:flex-none sm:px-3">
                                    <CalendarDaysIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                                    <span className="truncate">{monthLabel}</span>
                                    <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                                    <input
                                        type="month"
                                        value={month}
                                        max={currentMonth}
                                        aria-label="Select month"
                                        className="absolute inset-0 cursor-pointer opacity-0"
                                        onChange={(event) => {
                                            if (!event.target.value || event.target.value > currentMonth) return;
                                            setMonth(event.target.value);
                                            setPage(1);
                                        }}
                                    />
                                </label>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon-sm"
                                    className="shrink-0"
                                    aria-label="Next month"
                                    disabled={!canGoNext}
                                    onClick={() => {
                                        if (!canGoNext) return;
                                        setMonth((m) => shiftMonth(m, 1));
                                        setPage(1);
                                    }}
                                >
                                    <ChevronRightIcon className="size-4" />
                                </Button>
                            </div>

                            <div className="hidden flex-wrap justify-end gap-2 md:flex">{actionButtons}</div>
                            <div className="md:hidden">
                                <DropdownMenu>
                                    <DropdownMenuTrigger
                                        render={
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="w-full gap-1.5"
                                            >
                                                <MoreHorizontalIcon className="size-4" />
                                                Actions
                                            </Button>
                                        }
                                    />
                                    <DropdownMenuContent align="end" className="min-w-48">
                                        <DropdownMenuItem onClick={() => setFilterOpen(true)}>
                                            Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            disabled={exportCsv.isPending}
                                            onClick={() => exportCsv.mutate(exportPayload)}
                                        >
                                            Attendance Export
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {view === "detail" ? (
                    <Card className="shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base">Attendance Status Legend</CardTitle>
                            <CardDescription>Status codes used in the monthly matrix</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ul className="flex flex-wrap gap-x-4 gap-y-2">
                                {MATRIX_LEGEND.map((item) => (
                                    <li key={item.code} className="flex items-center gap-2 text-sm">
                                        <span
                                            className={cn(
                                                "inline-flex size-6 items-center justify-center rounded-md text-[0.65rem] font-semibold",
                                                MATRIX_TONE[item.code],
                                            )}
                                            aria-hidden
                                        >
                                            {item.code === "LATE" ? "L" : item.code}
                                        </span>
                                        <span>
                                            <span className="font-medium">{item.code}</span> {item.label}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>
                ) : null}

                <Card className="shadow-sm">
                    <CardContent className="pt-4">
                        <DataWrapper
                            isLoading={report.isLoading}
                            isError={report.isError}
                            error={report.error}
                            isEmpty={(report.data?.items.length ?? 0) === 0}
                            emptyTitle="No employees found"
                            emptyDescription="Nobody in your scope matches these filters for that month."
                            onRetry={() => void report.refetch()}
                        >
                            {view === "detail" ? (
                                <DetailList
                                    items={report.data?.items ?? []}
                                    dayKeys={dayKeys}
                                    today={today}
                                    page={page}
                                    pageSize={pageSize}
                                    onSelectCell={(employeeId, date) => setSelected({ employeeId, date })}
                                />
                            ) : (
                                <div className="overflow-x-auto">
                                    <SummaryTable items={report.data?.items ?? []} page={page} pageSize={pageSize} />
                                </div>
                            )}
                        </DataWrapper>

                        {report.data ? (
                            <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                                <div className="min-w-0 overflow-x-auto">
                                    <CustomPagination
                                        page={page}
                                        totalPages={report.data.totalPages}
                                        totalItems={report.data.total}
                                        pageSize={pageSize}
                                        onPageChange={setPage}
                                    />
                                </div>
                                <div className="flex items-center justify-between gap-2 sm:justify-end">
                                    <Label
                                        htmlFor="page-size"
                                        className="text-sm whitespace-nowrap text-muted-foreground"
                                    >
                                        Rows
                                    </Label>
                                    <Select
                                        value={String(pageSize)}
                                        items={PAGE_SIZES.map((size) => ({
                                            value: String(size),
                                            label: String(size),
                                        }))}
                                        onValueChange={(value) => {
                                            const next = Number(value) as (typeof PAGE_SIZES)[number];
                                            if (PAGE_SIZES.includes(next)) {
                                                setPageSize(next);
                                                setPage(1);
                                            }
                                        }}
                                    >
                                        <SelectTrigger id="page-size" className="w-20" aria-label="Page size">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {PAGE_SIZES.map((size) => (
                                                <SelectItem key={size} value={String(size)}>
                                                    {size}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        ) : null}
                    </CardContent>
                </Card>
            </div>

            <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
                <SheetContent side="right" className="w-full sm:max-w-md">
                    <SheetHeader>
                        <SheetTitle>Filters</SheetTitle>
                    </SheetHeader>
                    <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
                        <div className="space-y-2">
                            <Label htmlFor="filter-search">Search</Label>
                            <Input
                                id="filter-search"
                                value={searchInput}
                                onChange={(event) => setSearchInput(event.target.value)}
                                placeholder="Employee name or code"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Department</Label>
                            <Select
                                value={departmentId}
                                items={departmentItems}
                                onValueChange={(value) => resetPage(setDepartmentId)(value ?? ALL)}
                            >
                                <SelectTrigger aria-label="Department">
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
                        </div>
                        <div className="space-y-2">
                            <Label>Designation</Label>
                            <Select
                                value={designationId}
                                items={designationItems}
                                onValueChange={(value) => resetPage(setDesignationId)(value ?? ALL)}
                            >
                                <SelectTrigger aria-label="Designation">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {designationItems.map((item) => (
                                        <SelectItem key={item.value} value={item.value}>
                                            {item.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Employee status</Label>
                            <Select
                                value={employeeStatus}
                                items={statusItems}
                                onValueChange={(value) =>
                                    resetPage(setEmployeeStatus)((value as typeof employeeStatus) ?? ALL)
                                }
                            >
                                <SelectTrigger aria-label="Employee status">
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
                        </div>
                        <div className="space-y-2">
                            <Label>Attendance status</Label>
                            <Select
                                value={attendanceStatus}
                                items={attendanceItems}
                                onValueChange={(value) =>
                                    resetPage(setAttendanceStatus)((value as typeof attendanceStatus) ?? ALL)
                                }
                            >
                                <SelectTrigger aria-label="Attendance status">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {attendanceItems.map((item) => (
                                        <SelectItem key={item.value} value={item.value}>
                                            {item.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="mt-auto flex gap-2 pt-2">
                            <Button type="button" variant="outline" className="flex-1" onClick={clearFilters}>
                                Clear
                            </Button>
                            <Button type="button" className="flex-1" onClick={applyFilters}>
                                Apply
                            </Button>
                        </div>
                    </div>
                </SheetContent>
            </Sheet>

            <Sheet open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
                <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
                    <SheetHeader>
                        <SheetTitle>Day details</SheetTitle>
                    </SheetHeader>
                    <div className="px-4 pb-4">
                        {dayQuery.isLoading ? (
                            <p className="text-sm text-muted-foreground">Loading day…</p>
                        ) : (
                            <DayDetailsPanel
                                day={selectedDay}
                                canRequestCorrection={canRequestCorrection}
                                onRequestCorrection={(date) => setCorrectionDay(date)}
                            />
                        )}
                    </div>
                </SheetContent>
            </Sheet>

            <CorrectionRequestDialog
                open={correctionDay !== null}
                onClose={() => setCorrectionDay(null)}
                workDate={correctionDay ?? undefined}
            />
        </TooltipProvider>
    );
}

function EmployeeCell({ row }: { row: ReportItem }) {
    const name = getEmployeeFullName(row);
    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <UserAvatar name={name} size="sm" className={cn("shrink-0", avatarTone(name))} />
            <div className="min-w-0">
                <Link href={`/attendance/employee/${row.id}`} className="block truncate font-semibold hover:underline">
                    {name}
                </Link>
                <span className="mt-0.5 inline-flex rounded-md bg-muted px-1.5 py-0.5 text-[0.65rem] text-muted-foreground">
                    {row.employeeCode}
                </span>
            </div>
        </div>
    );
}

function EmpStatusPill({ status }: { status: ReportItem["status"] }) {
    if (status === "EXITED") {
        return (
            <span className="inline-flex rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Exited</span>
        );
    }
    return (
        <span className="inline-flex rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Active
        </span>
    );
}

function MatrixBadge({ day, onClick }: { day: ReportDayCell; onClick: () => void }) {
    if (day.code === "-") {
        return (
            <span className="text-muted-foreground" aria-label="Not marked">
                -
            </span>
        );
    }
    const tone = MATRIX_TONE[day.code as Exclude<MatrixCode, "-">];
    const label = MATRIX_CODE_LABELS[day.code];
    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <button
                        type="button"
                        className={cn(
                            "inline-flex min-w-8 items-center justify-center rounded-md px-1.5 py-1 text-[0.65rem] font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                            tone,
                        )}
                        aria-label={label}
                        title={label}
                        onClick={onClick}
                    >
                        {day.code}
                    </button>
                }
            />
            <TooltipContent>{cellTooltip(day)}</TooltipContent>
        </Tooltip>
    );
}

function emptyDay(date: string): ReportDayCell {
    return {
        date,
        status: "PENDING",
        code: "-",
        late: false,
        firstIn: null,
        lastOut: null,
        workedMinutes: 0,
        holidayName: null,
        leaveName: null,
        leaveIsPaid: null,
    };
}

/** One employee block with dates listed top-to-bottom (not as horizontal day columns). */
function DetailList({
    items,
    dayKeys,
    today,
    page,
    pageSize,
    onSelectCell,
}: {
    items: ReportItem[];
    dayKeys: string[];
    today: string;
    page: number;
    pageSize: number;
    onSelectCell: (employeeId: string, date: string) => void;
}) {
    return (
        <div className="space-y-4">
            {items.map((row, rowIndex) => {
                const byDate = new Map(row.days.map((day) => [day.date, day]));
                const serial = (page - 1) * pageSize + rowIndex + 1;
                return (
                    <section key={row.id} className="overflow-hidden rounded-xl border">
                        <header className="flex flex-col gap-2 border-b bg-muted/30 px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:px-4">
                            <div className="flex min-w-0 items-center gap-3">
                                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-medium text-muted-foreground">
                                    {serial}
                                </span>
                                <EmployeeCell row={row} />
                            </div>
                            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                                {row.departmentName ? (
                                    <span className="inline-flex max-w-[12rem] truncate rounded-full border px-2 py-0.5 text-xs sm:max-w-xs">
                                        {row.departmentName}
                                    </span>
                                ) : null}
                                <EmpStatusPill status={row.status} />
                            </div>
                        </header>

                        {/* Mobile: compact vertical day cards */}
                        <ul className="divide-y sm:hidden">
                            {dayKeys.map((date) => {
                                const day = byDate.get(date) ?? emptyDay(date);
                                const weekend = istWeekday(date) === 0 || istWeekday(date) === 6;
                                const isToday = date === today;
                                return (
                                    <li
                                        key={date}
                                        className={cn(
                                            "flex items-center gap-3 px-3 py-2.5",
                                            weekend && "bg-muted/30",
                                            isToday && "bg-primary/5",
                                        )}
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium tabular-nums">
                                                {formatDateKey(date, "dd MMM")}
                                                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                                    {WEEKDAY_SHORT[istWeekday(date)]}
                                                </span>
                                            </p>
                                            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                                                {day.firstIn || day.lastOut
                                                    ? `${day.firstIn ? formatTime(day.firstIn) : "—"} – ${day.lastOut ? formatTime(day.lastOut) : "—"}`
                                                    : "No punches"}
                                                {day.workedMinutes > 0 ? ` · ${formatMinutes(day.workedMinutes)}` : ""}
                                            </p>
                                        </div>
                                        <MatrixBadge day={day} onClick={() => onSelectCell(row.id, date)} />
                                    </li>
                                );
                            })}
                        </ul>

                        {/* sm+: full day table */}
                        <div className="hidden overflow-x-auto sm:block">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-28">Date</TableHead>
                                        <TableHead className="w-16">Day</TableHead>
                                        <TableHead className="w-24">Status</TableHead>
                                        <TableHead className="w-20">In</TableHead>
                                        <TableHead className="w-20">Out</TableHead>
                                        <TableHead className="w-24">Hours</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {dayKeys.map((date) => {
                                        const day = byDate.get(date) ?? emptyDay(date);
                                        const weekend = istWeekday(date) === 0 || istWeekday(date) === 6;
                                        const isToday = date === today;
                                        return (
                                            <TableRow
                                                key={date}
                                                className={cn(weekend && "bg-muted/30", isToday && "bg-primary/5")}
                                            >
                                                <TableCell className="font-medium tabular-nums">
                                                    {formatDateKey(date, "dd MMM")}
                                                </TableCell>
                                                <TableCell className="text-muted-foreground">
                                                    {WEEKDAY_SHORT[istWeekday(date)]}
                                                </TableCell>
                                                <TableCell>
                                                    <MatrixBadge day={day} onClick={() => onSelectCell(row.id, date)} />
                                                </TableCell>
                                                <TableCell className="text-muted-foreground tabular-nums">
                                                    {day.firstIn ? formatTime(day.firstIn) : "—"}
                                                </TableCell>
                                                <TableCell className="text-muted-foreground tabular-nums">
                                                    {day.lastOut ? formatTime(day.lastOut) : "—"}
                                                </TableCell>
                                                <TableCell className="text-muted-foreground tabular-nums">
                                                    {day.workedMinutes > 0 ? formatMinutes(day.workedMinutes) : "—"}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    </section>
                );
            })}
        </div>
    );
}

function SummaryTable({ items, page, pageSize }: { items: ReportItem[]; page: number; pageSize: number }) {
    const columns = [
        { key: "present", label: "Present" },
        { key: "absent", label: "Absent" },
        { key: "late", label: "Late" },
        { key: "holiday", label: "Holiday" },
        { key: "weekOff", label: "Week Off" },
        { key: "onLeave", label: "On Leave" },
        { key: "lwp", label: "LWP" },
        { key: "totalWorkingDays", label: "Total Working Days" },
    ] as const;

    return (
        <Table className="min-w-[40rem]">
            <TableHeader>
                <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead className="hidden md:table-cell">Department</TableHead>
                    <TableHead className="hidden sm:table-cell">Emp Status</TableHead>
                    {columns.map((col) => (
                        <TableHead
                            key={col.key}
                            className={cn(
                                "text-right whitespace-nowrap",
                                (col.key === "holiday" ||
                                    col.key === "weekOff" ||
                                    col.key === "lwp" ||
                                    col.key === "onLeave") &&
                                    "hidden lg:table-cell",
                            )}
                        >
                            {col.label}
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.map((row, rowIndex) => (
                    <TableRow key={row.id}>
                        <TableCell>
                            <span className="inline-flex size-7 items-center justify-center rounded-md bg-muted text-xs font-medium text-muted-foreground">
                                {(page - 1) * pageSize + rowIndex + 1}
                            </span>
                        </TableCell>
                        <TableCell>
                            <EmployeeCell row={row} />
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                            {row.departmentName ? (
                                <span className="inline-flex max-w-full truncate rounded-full border px-2 py-0.5 text-xs">
                                    {row.departmentName}
                                </span>
                            ) : (
                                "—"
                            )}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                            <EmpStatusPill status={row.status} />
                        </TableCell>
                        {columns.map((col) => (
                            <TableCell
                                key={col.key}
                                className={cn(
                                    "text-right tabular-nums",
                                    (col.key === "holiday" ||
                                        col.key === "weekOff" ||
                                        col.key === "lwp" ||
                                        col.key === "onLeave") &&
                                        "hidden lg:table-cell",
                                )}
                            >
                                {row.matrixSummary[col.key]}
                            </TableCell>
                        ))}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
