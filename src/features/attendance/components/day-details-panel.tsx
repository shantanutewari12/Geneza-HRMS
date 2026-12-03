import {
    AlarmClockIcon,
    CalendarOffIcon,
    CheckCircle2Icon,
    CircleDashedIcon,
    CircleHelpIcon,
    CirclePauseIcon,
    CircleXIcon,
    ClockAlertIcon,
    FilePenLineIcon,
    LogInIcon,
    LogOutIcon,
    MapPinIcon,
    MapPinOffIcon,
    PartyPopperIcon,
    PlaneIcon,
    SunIcon,
    TimerIcon,
    type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DAY_TONE, DayStatusBadge } from "@/features/attendance/components/day-status";
import { PunchLocation } from "@/features/attendance/components/punch-location";
import { PUNCH_KIND_LABELS, type DayStatus } from "@/features/attendance/constants";
import { formatMinutes } from "@/features/attendance/utils/attendance-rules";
import { accuracyLabel, describeDay, summariseLocations } from "@/features/attendance/utils/day-details";
import type { DayView } from "@/server/services/attendance";
import { formatDateKey, formatTime12 } from "@/lib/date";
import { cn } from "@/lib/utils";

const STATUS_ICON: Record<DayStatus, LucideIcon> = {
    PRESENT: CheckCircle2Icon,
    HALF_DAY: TimerIcon,
    ABSENT: CircleXIcon,
    INCOMPLETE: ClockAlertIcon,
    WEEKEND: CalendarOffIcon,
    HOLIDAY: PartyPopperIcon,
    ON_LEAVE: PlaneIcon,
    NOT_EMPLOYED: CircleDashedIcon,
    IN_PROGRESS: SunIcon,
    PENDING: CircleHelpIcon,
};

type DayDetailsPanelProps = {
    day: DayView | null;
    /** Offer to request a correction for this day (own past days only). */
    canRequestCorrection: boolean;
    onRequestCorrection: (date: string) => void;
};

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0 px-3 py-2.5 text-center">
            <p className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
            <p className="truncate text-sm font-semibold tabular-nums">{value}</p>
        </div>
    );
}

/** Everything about one day: the outcome, the hours, each punch and where it was made. */
export function DayDetailsPanel({ day, canRequestCorrection, onRequestCorrection }: DayDetailsPanelProps) {
    if (!day) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Day details</CardTitle>
                    <CardDescription>Select a day in the calendar.</CardDescription>
                </CardHeader>
            </Card>
        );
    }

    const tone = DAY_TONE[day.status];
    const { title, hint } = describeDay(day);
    const StatusIcon = day.status === "IN_PROGRESS" && !day.clockedIn ? CirclePauseIcon : STATUS_ICON[day.status];
    const locations = summariseLocations(day.punches);
    const accuracy = accuracyLabel(locations.bestAccuracyM);
    const hasPunches = day.punches.length > 0;

    return (
        <Card>
            <CardHeader>
                <CardTitle>{formatDateKey(day.date, "EEE, dd MMM yyyy")}</CardTitle>
                <CardDescription className="flex flex-wrap items-center gap-1.5">
                    <DayStatusBadge status={day.status} />
                    {day.late ? (
                        <Badge variant="outline" className="gap-1">
                            <AlarmClockIcon className="size-3" aria-hidden /> Late
                        </Badge>
                    ) : null}
                    {day.earlyDeparture ? <Badge variant="outline">Left early</Badge> : null}
                    {day.leaveName && day.status !== "ON_LEAVE" ? (
                        <Badge variant="outline">
                            {day.leaveDayPart === "FULL" ? "Worked on leave" : "Half day leave"}
                        </Badge>
                    ) : null}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 text-sm">
                <div className={cn("flex items-center gap-3 rounded-xl border p-3", tone.panel)}>
                    <StatusIcon className={cn("size-8 shrink-0", tone.text)} aria-hidden />
                    <div className="min-w-0">
                        <p className={cn("truncate text-base leading-tight font-semibold", tone.text)}>{title}</p>
                        <p className="text-xs text-muted-foreground">{hint}</p>
                    </div>
                </div>

                {hasPunches ? (
                    <div className="grid grid-cols-3 divide-x rounded-xl bg-muted/40">
                        <Stat label="First in" value={day.firstIn ? formatTime12(day.firstIn) : "—"} />
                        <Stat label="Last out" value={day.lastOut ? formatTime12(day.lastOut) : "—"} />
                        <Stat label="Worked" value={formatMinutes(day.workedMinutes)} />
                    </div>
                ) : day.status === "WEEKEND" ||
                  day.status === "HOLIDAY" ||
                  day.status === "ON_LEAVE" ||
                  day.status === "NOT_EMPLOYED" ? null : (
                    <p className="text-muted-foreground">No punches recorded.</p>
                )}

                {hasPunches ? (
                    <section aria-labelledby="punch-history" className="space-y-2">
                        <h3 id="punch-history" className="text-xs font-semibold tracking-wide uppercase">
                            Punch history
                        </h3>
                        <ol className="relative space-y-3 before:absolute before:top-3 before:bottom-3 before:left-4 before:w-px before:bg-border">
                            {day.punches.map((punch) => {
                                const isIn = punch.kind === "IN";
                                return (
                                    <li key={punch.id} className="relative flex items-start gap-3">
                                        <span
                                            className={cn(
                                                "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border bg-card",
                                                isIn ? "text-emerald-600" : "text-orange-600",
                                            )}
                                        >
                                            {isIn ? (
                                                <LogInIcon className="size-4" aria-hidden />
                                            ) : (
                                                <LogOutIcon className="size-4" aria-hidden />
                                            )}
                                        </span>
                                        <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                                            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                <span className="font-medium">{PUNCH_KIND_LABELS[punch.kind]}</span>
                                                <span className="tabular-nums">{formatTime12(punch.punchedAt)}</span>
                                                {punch.source === "CORRECTION" ? (
                                                    <Badge variant="outline" className="gap-1">
                                                        <FilePenLineIcon className="size-3" aria-hidden /> Corrected
                                                    </Badge>
                                                ) : null}
                                                {punch.source === "OFFLINE_SYNC" ? (
                                                    <Badge variant="outline">Offline</Badge>
                                                ) : null}
                                                {punch.needsReview ? (
                                                    <Badge
                                                        variant="secondary"
                                                        className="bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400"
                                                    >
                                                        HR will review
                                                    </Badge>
                                                ) : null}
                                            </p>
                                            <PunchLocation location={punch.location} className="wrap-break-word" />
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                    </section>
                ) : null}

                {hasPunches && day.punches.some((punch) => punch.location) ? (
                    <section aria-labelledby="location-details" className="space-y-2">
                        <h3 id="location-details" className="text-xs font-semibold tracking-wide uppercase">
                            Location
                        </h3>
                        <dl className="space-y-2 rounded-xl border p-3">
                            <div className="flex items-start gap-2">
                                {locations.places.length > 0 ? (
                                    <MapPinIcon className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                                ) : (
                                    <MapPinOffIcon
                                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                                        aria-hidden
                                    />
                                )}
                                <div className="min-w-0">
                                    <dt className="sr-only">Place</dt>
                                    <dd className="font-medium wrap-break-word">
                                        {locations.places.length > 0 ? locations.places.join(" · ") : "Not shared"}
                                    </dd>
                                    {locations.withoutLocation > 0 ? (
                                        <dd className="text-xs text-muted-foreground">
                                            {locations.withoutLocation === 1
                                                ? "1 punch has no location"
                                                : `${locations.withoutLocation} punches have no location`}
                                        </dd>
                                    ) : null}
                                </div>
                            </div>
                            {accuracy ? (
                                <div className="flex items-center justify-between gap-3 border-t pt-2 text-xs">
                                    <dt className="text-muted-foreground">Location accuracy</dt>
                                    <dd className="font-medium">{accuracy}</dd>
                                </div>
                            ) : null}
                        </dl>
                    </section>
                ) : null}

                {canRequestCorrection ? (
                    <Button variant="outline" className="w-full" onClick={() => onRequestCorrection(day.date)}>
                        <FilePenLineIcon /> Request correction
                    </Button>
                ) : null}
            </CardContent>
        </Card>
    );
}
