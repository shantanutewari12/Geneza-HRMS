"use client";

import { ChevronLeftIcon, ChevronRightIcon, FilePenLineIcon } from "lucide-react";
import { useState } from "react";
import { DataCard } from "@/components/layout/data-card";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CorrectionRequestDialog } from "@/features/attendance/components/correction-request-dialog";
import { DAY_TONE, DayStatusBadge } from "@/features/attendance/components/day-status";
import { PunchLocation } from "@/features/attendance/components/punch-location";
import { DAY_STATUS_LABELS, PUNCH_KIND_LABELS } from "@/features/attendance/constants";
import { useGetMonth } from "@/features/attendance/hooks/use-attendance";
import { formatMinutes } from "@/features/attendance/utils/attendance-rules";
import { istWeekday, shiftMonth } from "@/features/attendance/utils/ist";
import { formatDateKey, formatTime } from "@/lib/date";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

type AttendanceCalendarProps = {
    /** Month shown first ("YYYY-MM"), from the server so the page and the browser agree. */
    initialMonth: string;
    /** Today's IST day, from the server. */
    today: string;
    /** Someone else's calendar (read-only). Omit for the signed-in user's own. */
    employeeId?: string;
};

export function AttendanceCalendar({ initialMonth, today, employeeId }: AttendanceCalendarProps) {
    const [month, setMonth] = useState(initialMonth);
    const [selected, setSelected] = useState<string | null>(null);
    const [correctionDay, setCorrectionDay] = useState<string | null>(null);
    const query = useGetMonth({ month, employeeId });
    const data = query.data;

    const selectedDay = data?.days.find((day) => day.date === (selected ?? today)) ?? null;
    // Monday-first grid: pad the first week with empty cells.
    const leadingBlanks = data?.days[0] ? (istWeekday(data.days[0].date) + 6) % 7 : 0;
    const canRequestCorrection = data?.employee.isSelf === true && selectedDay !== null && selectedDay.date < today;
    const summary = data?.summary;

    return (
        <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <DataCard
                    title="Days present"
                    value={summary ? String(summary.presentEquivalent) : "–"}
                    description={summary ? `of ${summary.workingDays} working days so far` : undefined}
                    isLoading={query.isLoading}
                />
                <DataCard
                    title="Absent"
                    value={summary?.absent ?? "–"}
                    description={summary ? `${summary.incomplete} missing a clock out` : undefined}
                    isLoading={query.isLoading}
                />
                <DataCard
                    title="Late / early"
                    value={summary ? `${summary.late} / ${summary.earlyDepartures}` : "–"}
                    description="Late arrivals / early departures"
                    isLoading={query.isLoading}
                />
                <DataCard
                    title="Average hours"
                    value={summary ? formatMinutes(summary.averageWorkedMinutes) : "–"}
                    description={summary ? `${formatMinutes(summary.workedMinutes)} in total` : undefined}
                    isLoading={query.isLoading}
                />
            </div>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <Card>
                    <CardHeader>
                        <CardTitle>
                            {data ? `${data.employee.name}${data.employee.isSelf ? " (you)" : ""}` : "Attendance"}
                        </CardTitle>
                        <CardDescription>{formatDateKey(`${month}-01`, "MMMM yyyy")}</CardDescription>
                        <CardAction className="flex items-center gap-1">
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
                            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground uppercase">
                                {WEEKDAYS.map((weekday) => (
                                    <div key={weekday} className="py-1">
                                        {weekday}
                                    </div>
                                ))}
                            </div>
                            <div className="mt-1 grid grid-cols-7 gap-1">
                                {Array.from({ length: leadingBlanks }, (_, index) => (
                                    <div key={`blank-${index}`} aria-hidden />
                                ))}
                                {data?.days.map((day) => {
                                    const isSelected = day.date === (selected ?? today);
                                    return (
                                        <button
                                            key={day.date}
                                            type="button"
                                            onClick={() => setSelected(day.date)}
                                            aria-pressed={isSelected}
                                            aria-label={`${formatDateKey(day.date)}: ${day.holidayName ?? day.status}`}
                                            className={cn(
                                                "flex min-h-14 flex-col items-center justify-between rounded-md border border-transparent p-1.5 text-sm transition-colors hover:border-ring/50 sm:min-h-20 sm:items-start",
                                                DAY_TONE[day.status].cell,
                                                day.date === today && "ring-2 ring-primary/40",
                                                isSelected && "border-primary",
                                            )}
                                        >
                                            <span className="font-medium tabular-nums">
                                                {Number(day.date.slice(8))}
                                            </span>
                                            <span className="hidden w-full truncate text-left text-[0.7rem] text-muted-foreground sm:block">
                                                {day.status === "PRESENT" ||
                                                day.status === "HALF_DAY" ||
                                                (day.workedMinutes > 0 && day.status !== "PENDING")
                                                    ? formatMinutes(day.workedMinutes)
                                                    : (day.holidayName ??
                                                      (day.status === "ABSENT"
                                                          ? "Absent"
                                                          : day.status === "INCOMPLETE"
                                                            ? "No clock out"
                                                            : ""))}
                                            </span>
                                            <span
                                                className={cn("size-1.5 rounded-full", DAY_TONE[day.status].dot)}
                                                aria-hidden
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                {(
                                    [
                                        "PRESENT",
                                        "HALF_DAY",
                                        "ABSENT",
                                        "INCOMPLETE",
                                        "IN_PROGRESS",
                                        "HOLIDAY",
                                        "WEEKEND",
                                    ] as const
                                ).map((status) => (
                                    <li key={status} className="flex items-center gap-1.5">
                                        <span className={cn("size-2 rounded-full", DAY_TONE[status].dot)} aria-hidden />
                                        {DAY_STATUS_LABELS[status]}
                                    </li>
                                ))}
                            </ul>
                        </DataWrapper>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>{selectedDay ? formatDateKey(selectedDay.date) : "Day details"}</CardTitle>
                        <CardDescription>
                            {selectedDay ? (
                                <span className="flex flex-wrap items-center gap-2">
                                    <DayStatusBadge status={selectedDay.status} />
                                    {selectedDay.late ? <Badge variant="outline">Late</Badge> : null}
                                    {selectedDay.earlyDeparture ? <Badge variant="outline">Left early</Badge> : null}
                                    {selectedDay.holidayName ? <span>{selectedDay.holidayName}</span> : null}
                                </span>
                            ) : (
                                "Select a day"
                            )}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 text-sm">
                        {selectedDay ? (
                            <>
                                <p className="text-muted-foreground">
                                    Worked{" "}
                                    <span className="font-medium text-foreground">
                                        {formatMinutes(selectedDay.workedMinutes)}
                                    </span>
                                </p>
                                {selectedDay.punches.length > 0 ? (
                                    <ol className="space-y-1.5">
                                        {selectedDay.punches.map((punch) => (
                                            <li
                                                key={punch.id}
                                                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
                                            >
                                                <span>{PUNCH_KIND_LABELS[punch.kind]}</span>
                                                <span className="flex flex-wrap items-center justify-end gap-2">
                                                    <PunchLocation location={punch.location} />
                                                    {punch.source === "CORRECTION" ? (
                                                        <Badge variant="outline">Corrected</Badge>
                                                    ) : null}
                                                    {punch.source === "OFFLINE_SYNC" ? (
                                                        <Badge variant="outline">Offline</Badge>
                                                    ) : null}
                                                    <span className="tabular-nums">{formatTime(punch.punchedAt)}</span>
                                                </span>
                                            </li>
                                        ))}
                                    </ol>
                                ) : (
                                    <p className="text-muted-foreground">No punches recorded.</p>
                                )}
                                {canRequestCorrection ? (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setCorrectionDay(selectedDay.date)}
                                    >
                                        <FilePenLineIcon /> Request correction
                                    </Button>
                                ) : null}
                            </>
                        ) : null}
                    </CardContent>
                </Card>
            </div>

            <CorrectionRequestDialog
                open={correctionDay !== null}
                workDate={correctionDay ?? undefined}
                onClose={() => setCorrectionDay(null)}
            />
        </div>
    );
}
