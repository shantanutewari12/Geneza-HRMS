"use client";

import { CloudOffIcon, Loader2Icon, LogInIcon, LogOutIcon, MapPinIcon, MapPinOffIcon } from "lucide-react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DayStatusBadge } from "@/features/attendance/components/day-status";
import { PunchLocation, type PunchLocationView } from "@/features/attendance/components/punch-location";
import { ATTENDANCE_POLICY, PUNCH_KIND_LABELS, type PunchKind } from "@/features/attendance/constants";
import { useGetPlace, useGetToday } from "@/features/attendance/hooks/use-attendance";
import type { LocationPermission, SharedLocation } from "@/features/attendance/hooks/use-location-access";
import { usePunch } from "@/features/attendance/hooks/use-punch";
import type { PunchLocation as PunchLocationInput } from "@/features/attendance/schemas";
import { workedMinutesOf } from "@/features/attendance/utils/attendance-rules";
import { arrivalHint, greetingFor, welcomeLine } from "@/features/attendance/utils/clock-card";
import { istInstant } from "@/features/attendance/utils/ist";
import { formatPlace } from "@/features/attendance/utils/place";
import { buildTimeline } from "@/features/attendance/utils/timeline";
import { formatClockParts, formatDateKey, formatTime12 } from "@/lib/date";
import { useNow } from "@/lib/hooks/use-now";
import { cn } from "@/lib/utils";

/** A punch waiting on this device has no place name yet; the server names it when it syncs. */
const queuedLocation = (location: PunchLocationInput | undefined): PunchLocationView | null =>
    location ? { status: location.status, city: null, state: null, country: null, accuracyM: null } : null;

const formatWorked = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
const clockHours = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * Today's attendance: greeting, the live clock (or the hours logged so far), the day at a glance, one big
 * clock in / clock out button and the city the punch will be recorded from.
 */
export function PunchCard({ name }: { name: string }) {
    const today = useGetToday();
    const { queued, pending, stage, online, submit, rejected, dismissRejected, location } = usePunch();
    const place = useGetPlace(location.live?.location ?? null);
    const now = useNow(1000);
    const data = today.data;
    const firstName = name.trim().split(/\s+/)[0] ?? name;

    const serverPunches = (data?.punches ?? []).map((punch) => ({
        id: punch.id,
        kind: punch.kind,
        at: new Date(punch.punchedAt),
        queued: false,
        needsReview: punch.needsReview,
        location: punch.location as PunchLocationView | null,
    }));
    // Punches still on this device count towards what the employee sees, so the screen matches reality offline.
    const queuedPunches = queued
        .map((punch) => ({
            id: punch.idempotencyKey,
            kind: punch.kind,
            at: new Date(punch.deviceTime),
            queued: true,
            needsReview: false,
            location: queuedLocation(punch.location),
        }))
        .sort((a, b) => a.at.getTime() - b.at.getTime());
    const all = [...serverPunches, ...queuedPunches];

    const lastQueued = queuedPunches.at(-1);
    const nextKind: PunchKind = lastQueued ? (lastQueued.kind === "IN" ? "OUT" : "IN") : (data?.nextKind ?? "IN");
    const clockedIn = nextKind === "OUT";
    const firstIn = all.find((punch) => punch.kind === "IN")?.at ?? null;
    const lastOut = all.findLast((punch) => punch.kind === "OUT")?.at ?? null;
    const worked = workedMinutesOf(all, now);

    const clock = now ? formatClockParts(now) : null;
    const timeline = data ? buildTimeline({ date: data.date, punches: all, now, isToday: true }) : null;
    const offDay = data?.day.status === "HOLIDAY" || data?.day.status === "WEEKEND" || data?.day.status === "ON_LEAVE";
    const hint = now && !clockedIn && all.length === 0 && !offDay ? arrivalHint(now) : null;

    const buttonLabel =
        stage === "locating" ? "Getting your location…" : stage === "saving" ? "Saving…" : PUNCH_KIND_LABELS[nextKind];

    return (
        <Card>
            <CardContent className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-xl leading-tight font-semibold tracking-tight">
                            {now ? greetingFor(now) : "Hello"}, {firstName}.
                        </h2>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                            {data ? welcomeLine({ clockedIn, hasPunches: all.length > 0 }) : "\u00a0"}
                        </p>
                    </div>
                    <UserAvatar name={name} size="lg" />
                </div>

                <DataWrapper
                    isLoading={today.isLoading}
                    isError={today.isError}
                    error={today.error}
                    onRetry={() => void today.refetch()}
                >
                    {data && timeline ? (
                        <div className="space-y-5">
                            <div className="space-y-1">
                                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                    {clockedIn ? "Logged hours" : formatDateKey(data.date, "EEE, dd MMM")}
                                </p>

                                {clockedIn ? (
                                    <>
                                        <p className="flex items-baseline gap-2 tabular-nums" aria-live="off">
                                            <span className="text-5xl font-semibold tracking-tight text-emerald-500">
                                                {clockHours(worked)}
                                            </span>
                                            <span className="text-lg font-medium text-muted-foreground">HRS</span>
                                        </p>
                                        <p className="text-sm text-muted-foreground">
                                            Since first in at {firstIn ? formatTime12(firstIn) : "—"}
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <p className="flex items-baseline gap-1.5 tabular-nums" aria-live="off">
                                            <span className="text-5xl font-semibold tracking-tight">
                                                {clock ? clock.time : "--:--"}
                                            </span>
                                            <span className="text-xl font-medium text-muted-foreground">
                                                {clock?.period ?? ""}
                                            </span>
                                        </p>
                                        {hint ? (
                                            <p
                                                className={cn(
                                                    "text-sm font-medium",
                                                    hint.tone === "ok"
                                                        ? "text-emerald-600 dark:text-emerald-400"
                                                        : "text-amber-600 dark:text-amber-400",
                                                )}
                                            >
                                                {hint.text}
                                            </p>
                                        ) : (
                                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                                <DayStatusBadge status={data.day.status} />
                                                {offDay ? (
                                                    <span className="text-sm text-muted-foreground">
                                                        {data.day.holidayName ?? data.day.leaveName ?? "Weekly off"}
                                                    </span>
                                                ) : data.day.firstIn ? (
                                                    <span
                                                        className={cn(
                                                            "text-sm",
                                                            data.day.late
                                                                ? "text-amber-600 dark:text-amber-400"
                                                                : "text-emerald-600 dark:text-emerald-400",
                                                        )}
                                                    >
                                                        {data.day.late ? "Arrived late" : "Arrived on time"}
                                                    </span>
                                                ) : null}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>

                            <div>
                                <div
                                    role="img"
                                    aria-label={`Your day from 7 AM to 9 PM. ${formatWorked(worked)} logged so far.`}
                                    className="relative h-2.5 overflow-hidden rounded-full bg-muted"
                                >
                                    <div
                                        className="absolute inset-y-0 bg-primary/15"
                                        style={{ left: `${timeline.shift.left}%`, width: `${timeline.shift.width}%` }}
                                    />
                                    {timeline.worked.map((bar, index) => (
                                        <div
                                            key={`${bar.left}-${index}`}
                                            className="absolute inset-y-0 bg-emerald-500"
                                            style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
                                        />
                                    ))}
                                    {timeline.nowMarker !== null ? (
                                        <div
                                            className="absolute inset-y-0 w-0.5 bg-foreground/60"
                                            style={{ left: `${timeline.nowMarker}%` }}
                                        />
                                    ) : null}
                                </div>
                                <div className="relative mt-1.5 h-3.5 text-[10px] text-muted-foreground" aria-hidden>
                                    {timeline.ticks.map((tick) => (
                                        <span
                                            key={tick.label}
                                            className="absolute -translate-x-1/2 whitespace-nowrap"
                                            style={{ left: `${tick.left}%` }}
                                        >
                                            {tick.label}
                                        </span>
                                    ))}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Shift {formatTime12(istInstant(data.date, ATTENDANCE_POLICY.shiftStart))} –{" "}
                                    {formatTime12(istInstant(data.date, ATTENDANCE_POLICY.shiftEnd))}
                                </p>
                            </div>

                            <div className="space-y-3">
                                <Button
                                    size="lg"
                                    className={cn(
                                        "h-14 w-full rounded-xl text-base font-semibold text-white shadow-md transition-colors",
                                        clockedIn
                                            ? "bg-orange-500 shadow-orange-500/25 hover:bg-orange-600"
                                            : "bg-emerald-500 shadow-emerald-500/25 hover:bg-emerald-600",
                                    )}
                                    disabled={pending || !data.canPunch}
                                    onClick={() => void submit(nextKind)}
                                >
                                    {pending ? (
                                        <Loader2Icon className="animate-spin" aria-hidden />
                                    ) : clockedIn ? (
                                        <LogOutIcon aria-hidden />
                                    ) : (
                                        <LogInIcon aria-hidden />
                                    )}
                                    {buttonLabel}
                                </Button>

                                <LocationLine
                                    permission={location.permission}
                                    live={location.live?.location ?? null}
                                    failed={location.lookupFailed}
                                    placeName={formatPlace(place.data?.place)}
                                    placeLoading={place.isLoading}
                                    busy={pending}
                                    onEnable={() => void location.request()}
                                />
                            </div>

                            {!online || queued.length > 0 ? (
                                <p
                                    role="status"
                                    className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400"
                                >
                                    <CloudOffIcon className="size-4 shrink-0" aria-hidden />
                                    {online
                                        ? `${queued.length} punch${queued.length === 1 ? "" : "es"} waiting to sync.`
                                        : "You are offline. Punches are saved on this device and sent when you reconnect."}
                                </p>
                            ) : null}

                            {rejected.length > 0 ? (
                                <div
                                    role="alert"
                                    className="space-y-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                                >
                                    {rejected.map((item, index) => (
                                        <p key={`${item.deviceTime}-${index}`}>
                                            Your {PUNCH_KIND_LABELS[item.kind].toLowerCase()} at{" "}
                                            {formatTime12(new Date(item.deviceTime))} was not recorded: {item.message}{" "}
                                            You can ask HR to fix the day with a correction request.
                                        </p>
                                    ))}
                                    <Button type="button" size="sm" variant="outline" onClick={dismissRejected}>
                                        Dismiss
                                    </Button>
                                </div>
                            ) : null}

                            <dl className="grid grid-cols-3 divide-x rounded-xl bg-muted/40 py-3 text-center">
                                <Stat label="First in" value={firstIn ? formatTime12(firstIn) : "—"} />
                                <Stat label="Last out" value={lastOut ? formatTime12(lastOut) : "—"} />
                                <Stat label="Worked" value={formatWorked(worked)} />
                            </dl>

                            {all.length > 0 ? (
                                <ol className="space-y-2.5 text-sm">
                                    {all.map((punch) => (
                                        <li key={punch.id} className="flex items-start gap-3">
                                            <span
                                                className={cn(
                                                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full",
                                                    punch.kind === "IN"
                                                        ? "bg-emerald-500/10 text-emerald-600"
                                                        : "bg-orange-500/10 text-orange-500",
                                                )}
                                            >
                                                {punch.kind === "IN" ? (
                                                    <LogInIcon className="size-3.5" aria-hidden />
                                                ) : (
                                                    <LogOutIcon className="size-3.5" aria-hidden />
                                                )}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-medium">{PUNCH_KIND_LABELS[punch.kind]}</span>
                                                    <span className="tabular-nums">{formatTime12(punch.at)}</span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                    <PunchLocation location={punch.location} />
                                                    {punch.queued ? (
                                                        <Badge variant="outline">Waiting to sync</Badge>
                                                    ) : null}
                                                    {punch.needsReview ? (
                                                        <Badge variant="outline">HR will review</Badge>
                                                    ) : null}
                                                </div>
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            ) : null}
                        </div>
                    ) : null}
                </DataWrapper>
            </CardContent>
        </Card>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="px-1">
            <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">{value}</dd>
        </div>
    );
}

/** One quiet line under the button: the city and state the punch will be recorded from, or how to fix that. */
function LocationLine({
    permission,
    live,
    failed,
    placeName,
    placeLoading,
    busy,
    onEnable,
}: {
    permission: LocationPermission;
    live: SharedLocation | null;
    failed: boolean;
    placeName: string | null;
    placeLoading: boolean;
    busy: boolean;
    onEnable: () => void;
}) {
    const line = "flex items-center justify-center gap-2 text-center text-sm";

    if (permission === "granted" && live) {
        return (
            <p className={cn(line, "text-foreground")} role="status">
                <span className="relative flex size-2 shrink-0" aria-hidden>
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                </span>
                {placeName ?? (placeLoading ? "Finding your city…" : "Location is on")}
            </p>
        );
    }

    if (permission === "granted") {
        return (
            <p className={cn(line, "text-muted-foreground")} role="status">
                {failed ? (
                    <>
                        <MapPinOffIcon className="size-4 shrink-0 text-amber-500" aria-hidden />
                        Cannot find your location right now
                    </>
                ) : (
                    <>
                        <Loader2Icon className="size-4 shrink-0 animate-spin" aria-hidden />
                        Finding your location…
                    </>
                )}
            </p>
        );
    }

    if (permission === "denied") {
        return (
            <p className={cn(line, "text-amber-600 dark:text-amber-400")} role="status">
                <MapPinOffIcon className="size-4 shrink-0" aria-hidden />
                Location is blocked. Allow it in your browser settings.
            </p>
        );
    }

    if (permission === "unsupported") {
        return (
            <p className={cn(line, "text-muted-foreground")} role="status">
                <MapPinOffIcon className="size-4 shrink-0" aria-hidden />
                This browser cannot share a location.
            </p>
        );
    }

    return (
        <div className="flex justify-center">
            <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onEnable}
                disabled={busy || permission === "checking"}
                className="text-muted-foreground"
            >
                <MapPinIcon aria-hidden />
                Share my location
            </Button>
        </div>
    );
}
