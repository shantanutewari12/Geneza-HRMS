"use client";

import { ChevronLeftIcon, ChevronRightIcon, PartyPopperIcon } from "lucide-react";
import { useState } from "react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AttendanceSummary } from "@/features/attendance/components/attendance-summary";
import { CorrectionRequestDialog } from "@/features/attendance/components/correction-request-dialog";
import { DayDetailsPanel } from "@/features/attendance/components/day-details-panel";
import { DAY_TONE } from "@/features/attendance/components/day-status";
import { DAY_STATUS_LABELS } from "@/features/attendance/constants";
import { useGetMonth } from "@/features/attendance/hooks/use-attendance";
import { calendarCellLabel } from "@/features/attendance/utils/day-details";
import { istWeekday, shiftMonth } from "@/features/attendance/utils/ist";
import { formatDateKey } from "@/lib/date";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const LEGEND = [
    "PRESENT",
    "HALF_DAY",
    "ABSENT",
    "INCOMPLETE",
    "IN_PROGRESS",
    "ON_LEAVE",
    "HOLIDAY",
    "WEEKEND",
] as const;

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

    const activeDate = selected ?? today;
    const selectedDay = data?.days.find((day) => day.date === activeDate) ?? null;
    // Monday-first grid: pad the first week, and the last, so every row has seven cells.
    const leadingBlanks = data?.days[0] ? (istWeekday(data.days[0].date) + 6) % 7 : 0;
    const trailingBlanks = data ? (7 - ((leadingBlanks + data.days.length) % 7)) % 7 : 0;
    const canRequestCorrection = data?.employee.isSelf === true && selectedDay !== null && selectedDay.date < today;

    return (
        <div className="space-y-4">
            <AttendanceSummary summary={data?.summary} isLoading={query.isLoading} />

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">{formatDateKey(`${month}-01`, "MMMM yyyy")}</CardTitle>
                        <CardDescription className="truncate">
                            {data ? `${data.employee.name}${data.employee.isSelf ? " (you)" : ""}` : "Attendance"}
                        </CardDescription>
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
                                        <div
                                            key={weekday}
                                            className={cn("truncate py-1", index >= 5 && "text-muted-foreground/60")}
                                        >
                                            <span className="@min-[20rem]:hidden">{weekday.slice(0, 1)}</span>
                                            <span className="hidden @min-[20rem]:inline">{weekday}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-1 grid grid-cols-7 gap-1 @xl:gap-2">
                                    {Array.from({ length: leadingBlanks }, (_, index) => (
                                        <div
                                            key={`lead-${index}`}
                                            aria-hidden
                                            className="min-h-14 rounded-lg bg-muted/20 @xl:min-h-24"
                                        />
                                    ))}
                                    {data?.days.map((day) => {
                                        const isSelected = day.date === activeDate;
                                        const isToday = day.date === today;
                                        const isFuture = day.date > today;
                                        const tone = DAY_TONE[day.status];
                                        const label = calendarCellLabel(day);
                                        return (
                                            <button
                                                key={day.date}
                                                type="button"
                                                onClick={() => setSelected(day.date)}
                                                aria-pressed={isSelected}
                                                aria-current={isToday ? "date" : undefined}
                                                aria-label={`${formatDateKey(day.date)}: ${day.holidayName ?? (day.status === "ON_LEAVE" ? day.leaveName : null) ?? DAY_STATUS_LABELS[day.status]}`}
                                                className={cn(
                                                    "flex min-h-14 min-w-0 flex-col items-stretch justify-between rounded-lg border p-1 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring @xl:min-h-24 @xl:p-2",
                                                    tone.cell,
                                                    isFuture && "opacity-60",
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
                                                        {Number(day.date.slice(8))}
                                                    </span>
                                                    {day.status === "HOLIDAY" ? (
                                                        <PartyPopperIcon
                                                            className={cn("hidden size-3.5 @xl:block", tone.text)}
                                                            aria-hidden
                                                        />
                                                    ) : (
                                                        <span
                                                            className={cn(
                                                                "mt-1 size-1.5 rounded-full @xl:size-2",
                                                                tone.dot,
                                                            )}
                                                            aria-hidden
                                                        />
                                                    )}
                                                </span>
                                                <span className="min-w-0 space-y-0.5">
                                                    <span
                                                        className={cn(
                                                            "block truncate text-[0.6rem] leading-tight font-medium tabular-nums @xl:text-xs",
                                                            day.workedMinutes > 0 ? "text-foreground" : tone.text,
                                                            // On a phone only worked hours fit; names are for wider cells.
                                                            day.workedMinutes === 0 && "hidden @xl:block",
                                                        )}
                                                    >
                                                        {label}
                                                    </span>
                                                    {day.late || day.earlyDeparture ? (
                                                        <span className="hidden truncate text-[0.65rem] leading-tight text-amber-700 @xl:block dark:text-amber-400">
                                                            {day.late ? "Late" : "Left early"}
                                                        </span>
                                                    ) : null}
                                                </span>
                                            </button>
                                        );
                                    })}
                                    {Array.from({ length: trailingBlanks }, (_, index) => (
                                        <div
                                            key={`trail-${index}`}
                                            aria-hidden
                                            className="min-h-14 rounded-lg bg-muted/20 @xl:min-h-24"
                                        />
                                    ))}
                                </div>
                                <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
                                    {LEGEND.map((status) => (
                                        <li key={status} className="flex items-center gap-1.5">
                                            <span
                                                className={cn("size-2 rounded-full", DAY_TONE[status].dot)}
                                                aria-hidden
                                            />
                                            {DAY_STATUS_LABELS[status]}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </DataWrapper>
                    </CardContent>
                </Card>

                <DayDetailsPanel
                    day={selectedDay}
                    canRequestCorrection={canRequestCorrection}
                    onRequestCorrection={setCorrectionDay}
                />
            </div>

            <CorrectionRequestDialog
                open={correctionDay !== null}
                workDate={correctionDay ?? undefined}
                onClose={() => setCorrectionDay(null)}
            />
        </div>
    );
}
