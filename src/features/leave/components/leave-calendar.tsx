"use client";

import { ChevronLeftIcon, ChevronRightIcon, PartyPopperIcon, PlaneIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isWeeklyOff } from "@/features/attendance/utils/attendance-rules";
import { istWeekday, shiftMonth } from "@/features/attendance/utils/ist";
import { ApplyLeaveDialog } from "@/features/leave/components/apply-leave-dialog";
import { LEAVE_DAY_PART_LABELS } from "@/features/leave/constants";
import { useGetLeaveCalendar } from "@/features/leave/hooks/use-leave";
import { leavesOnDate } from "@/features/leave/utils/leave-days";
import { formatDays, formatLeavePeriod } from "@/features/leave/utils/leave-format";
import { addDays, daysInMonth, parseMonthKey } from "@/features/attendance/utils/ist";
import { formatDateKey } from "@/lib/date";
import type { CalendarLeave } from "@/server/services/leave";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MAX_CHIPS = 2;

const firstName = (name: string) => name.split(" ")[0] ?? name;

/** One person's leave in a cell: yours stand out, and requests still waiting are drawn dashed. */
function chipClass(leave: CalendarLeave) {
    if (leave.status === "PENDING") {
        return "border border-dashed border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300";
    }
    return leave.isSelf
        ? "bg-primary/15 text-primary"
        : "bg-indigo-500/12 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200";
}

type LeaveCalendarProps = {
    /** Month shown first ("YYYY-MM"), from the server so the page and the browser agree. */
    initialMonth: string;
    /** Today's IST day, from the server. */
    today: string;
    /** Whether to offer applying for leave from the calendar. */
    canApply: boolean;
};

/** A month of leave: who is out each day, plus company holidays. Shows only what the caller is allowed to see. */
export function LeaveCalendar({ initialMonth, today, canApply }: LeaveCalendarProps) {
    const [month, setMonth] = useState(initialMonth);
    const [selected, setSelected] = useState<string | null>(null);
    const [applyFrom, setApplyFrom] = useState<string | null>(null);
    const query = useGetLeaveCalendar(month);
    const data = query.data;

    const dates = useMemo(() => {
        const parsed = parseMonthKey(month);
        if (!parsed) return [];
        const first = `${month}-01`;
        return Array.from({ length: daysInMonth(parsed.year, parsed.month) }, (_, index) => addDays(first, index));
    }, [month]);
    const holidays = useMemo(
        () => new Map((data?.holidays ?? []).map((holiday) => [holiday.date, holiday.name])),
        [data],
    );

    // Someone is not "out" on a weekly off or a holiday, whatever span their request covers.
    const outOn = (date: string) =>
        holidays.has(date) || isWeeklyOff(date) ? [] : leavesOnDate(data?.leaves ?? [], date);

    const activeDate = selected ?? (today.slice(0, 7) === month ? today : `${month}-01`);
    const selectedLeaves = outOn(activeDate);
    const selectedHoliday = holidays.get(activeDate);

    const leadingBlanks = dates[0] ? (istWeekday(dates[0]) + 6) % 7 : 0;
    const trailingBlanks = (7 - ((leadingBlanks + dates.length) % 7)) % 7;

    return (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">{formatDateKey(`${month}-01`, "MMMM yyyy")}</CardTitle>
                    <CardDescription>Dashed outlines are requests still waiting for approval.</CardDescription>
                    <CardAction className="flex items-center gap-1.5">
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label="Previous month"
                            onClick={() => setMonth((current) => shiftMonth(current, -1))}
                        >
                            <ChevronLeftIcon />
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                setMonth(today.slice(0, 7));
                                setSelected(today);
                            }}
                        >
                            Today
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label="Next month"
                            onClick={() => setMonth((current) => shiftMonth(current, 1))}
                        >
                            <ChevronRightIcon />
                        </Button>
                    </CardAction>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        onRetry={() => void query.refetch()}
                    >
                        <div className="@container">
                            <div className="grid grid-cols-7 gap-1 text-center text-[0.65rem] font-semibold tracking-wide text-muted-foreground uppercase @xl:gap-2 @xl:text-xs">
                                {WEEKDAYS.map((weekday, index) => (
                                    <div key={weekday} className={cn("py-1", index >= 5 && "text-muted-foreground/60")}>
                                        {weekday}
                                    </div>
                                ))}
                            </div>
                            <div className="mt-1 grid grid-cols-7 gap-1 @xl:gap-2">
                                {Array.from({ length: leadingBlanks }, (_, index) => (
                                    <div key={`lead-${index}`} aria-hidden />
                                ))}
                                {dates.map((date) => {
                                    const out = outOn(date);
                                    const holiday = holidays.get(date);
                                    const off = isWeeklyOff(date);
                                    const isToday = date === today;
                                    const isSelected = date === activeDate;
                                    return (
                                        <button
                                            key={date}
                                            type="button"
                                            onClick={() => setSelected(date)}
                                            aria-pressed={isSelected}
                                            aria-current={isToday ? "date" : undefined}
                                            aria-label={`${formatDateKey(date)}: ${
                                                out.length > 0
                                                    ? `${out.length} ${out.length === 1 ? "person" : "people"} on leave`
                                                    : (holiday ?? "no one on leave")
                                            }`}
                                            className={cn(
                                                "flex min-h-14 min-w-0 flex-col items-stretch justify-between gap-1 rounded-lg border p-1 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring @xl:min-h-24 @xl:p-2",
                                                holiday
                                                    ? "border-sky-500/25 bg-sky-500/10 hover:bg-sky-500/16"
                                                    : off
                                                      ? "border-transparent bg-muted/70 text-muted-foreground hover:bg-muted"
                                                      : "border-border bg-card hover:bg-muted/50",
                                                isSelected && "border-primary ring-2 ring-primary/30",
                                            )}
                                        >
                                            <span className="flex items-start justify-between gap-1">
                                                <span
                                                    className={cn(
                                                        "flex size-5 items-center justify-center rounded-full text-xs font-semibold tabular-nums @xl:size-6 @xl:text-sm",
                                                        isToday && "bg-primary text-primary-foreground",
                                                    )}
                                                >
                                                    {Number(date.slice(8))}
                                                </span>
                                                {holiday ? (
                                                    <PartyPopperIcon
                                                        className="hidden size-3.5 text-sky-700 @xl:block dark:text-sky-400"
                                                        aria-hidden
                                                    />
                                                ) : null}
                                            </span>
                                            <span className="min-w-0 space-y-0.5">
                                                {holiday ? (
                                                    <span className="hidden truncate text-xs font-medium text-sky-700 @xl:block dark:text-sky-400">
                                                        {holiday}
                                                    </span>
                                                ) : null}
                                                {/* Names need room; on a phone the count is enough. */}
                                                {out.slice(0, MAX_CHIPS).map((leave) => (
                                                    <span
                                                        key={leave.requestId}
                                                        className={cn(
                                                            "hidden truncate rounded px-1.5 py-0.5 text-[0.7rem] leading-tight font-medium @xl:block",
                                                            chipClass(leave),
                                                        )}
                                                    >
                                                        {leave.isSelf ? "You" : firstName(leave.employeeName)}
                                                        {leave.dayPart === "FULL"
                                                            ? ""
                                                            : ` · ${leave.dayPart === "FIRST_HALF" ? "AM" : "PM"}`}
                                                    </span>
                                                ))}
                                                {out.length > MAX_CHIPS ? (
                                                    <span className="hidden text-[0.7rem] text-muted-foreground @xl:block">
                                                        +{out.length - MAX_CHIPS} more
                                                    </span>
                                                ) : null}
                                                {out.length > 0 ? (
                                                    <span className="block text-[0.65rem] font-semibold text-indigo-700 tabular-nums @xl:hidden dark:text-indigo-300">
                                                        {out.length} out
                                                    </span>
                                                ) : null}
                                            </span>
                                        </button>
                                    );
                                })}
                                {Array.from({ length: trailingBlanks }, (_, index) => (
                                    <div key={`trail-${index}`} aria-hidden />
                                ))}
                            </div>
                        </div>
                    </DataWrapper>
                </CardContent>
            </Card>

            <Card className="self-start">
                <CardHeader>
                    <CardTitle>{formatDateKey(activeDate, "EEE, dd MMM yyyy")}</CardTitle>
                    <CardDescription className="flex flex-wrap items-center gap-1.5">
                        {selectedHoliday ? (
                            <Badge variant="secondary">{selectedHoliday}</Badge>
                        ) : isWeeklyOff(activeDate) ? (
                            <Badge variant="secondary">Weekly off</Badge>
                        ) : (
                            `${selectedLeaves.length} ${selectedLeaves.length === 1 ? "person" : "people"} on leave`
                        )}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                    {selectedLeaves.length === 0 ? (
                        <p className="text-muted-foreground">
                            {selectedHoliday || isWeeklyOff(activeDate)
                                ? "No leave is counted today."
                                : "Nobody is out."}
                        </p>
                    ) : (
                        <ul className="divide-y">
                            {selectedLeaves.map((leave) => (
                                <li
                                    key={leave.requestId}
                                    className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
                                >
                                    <span
                                        className={cn(
                                            "flex size-8 shrink-0 items-center justify-center rounded-full",
                                            chipClass(leave),
                                        )}
                                    >
                                        <PlaneIcon className="size-4" aria-hidden />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center justify-between gap-x-2">
                                            <p className="truncate font-medium">
                                                {leave.employeeName}
                                                {leave.isSelf ? " (you)" : ""}
                                            </p>
                                            {leave.status === "PENDING" ? <StatusBadge status="PENDING" /> : null}
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {leave.leaveTypeName ? `${leave.leaveTypeName} · ` : ""}
                                            {leave.days !== null ? `${formatDays(leave.days)} · ` : ""}
                                            {formatLeavePeriod(leave)}
                                        </p>
                                        {leave.dayPart !== "FULL" && leave.startDate !== leave.endDate ? (
                                            <p className="text-xs text-muted-foreground">
                                                {LEAVE_DAY_PART_LABELS[leave.dayPart]}
                                            </p>
                                        ) : null}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    {canApply && activeDate >= today ? (
                        <Button variant="outline" className="w-full" onClick={() => setApplyFrom(activeDate)}>
                            <PlaneIcon /> Apply for leave on this day
                        </Button>
                    ) : null}
                </CardContent>
            </Card>

            {canApply ? (
                <ApplyLeaveDialog
                    open={applyFrom !== null}
                    startDate={applyFrom ?? undefined}
                    onClose={() => setApplyFrom(null)}
                />
            ) : null}
        </div>
    );
}
