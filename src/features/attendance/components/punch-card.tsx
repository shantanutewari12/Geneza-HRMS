"use client";

import { CloudOffIcon, Loader2Icon, LogInIcon, LogOutIcon, MapPinIcon, MapPinOffIcon } from "lucide-react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Button } from "@/components/ui/button";
import { ATTENDANCE_POLICY, PUNCH_KIND_LABELS, type PunchKind } from "@/features/attendance/constants";
import { useGetPlace, useGetToday } from "@/features/attendance/hooks/use-attendance";
import type { LocationPermission, SharedLocation } from "@/features/attendance/hooks/use-location-access";
import { usePunch } from "@/features/attendance/hooks/use-punch";
import { formatMinutes, workedMinutesOf } from "@/features/attendance/utils/attendance-rules";
import { istInstant } from "@/features/attendance/utils/ist";
import { formatPlace } from "@/features/attendance/utils/place";
import { shiftProgressPercent } from "@/features/attendance/utils/shift-progress";
import { formatClockParts, formatDateKey, formatTime12 } from "@/lib/date";
import { useNow } from "@/lib/hooks/use-now";
import { cn } from "@/lib/utils";

type StatusChip = { label: string; working?: boolean };

function statusChipOf({
    clockedIn,
    dayComplete,
    day,
}: {
    clockedIn: boolean;
    dayComplete: boolean;
    day: { status: string; holidayName: string | null; leaveName: string | null };
}): StatusChip {
    if (clockedIn) return { label: "Working", working: true };
    if (dayComplete) return { label: "Day complete" };
    if (day.status === "WEEKEND") return { label: "Weekly off" };
    if (day.status === "HOLIDAY") return { label: day.holidayName ?? "Holiday" };
    if (day.status === "ON_LEAVE") return { label: day.leaveName ?? "On leave" };
    return { label: "Not clocked in" };
}

/**
 * Today's attendance clock card: live time, shift progress, one clock in / out action, and the day at a glance.
 */
export function PunchCard() {
    const today = useGetToday();
    const { queued, pending, stage, online, submit, rejected, dismissRejected, location } = usePunch();
    const place = useGetPlace(location.live?.location ?? null);
    const now = useNow(1000);
    const data = today.data;

    const serverPunches = (data?.punches ?? []).map((punch) => ({
        id: punch.id,
        kind: punch.kind,
        at: new Date(punch.punchedAt),
        queued: false,
    }));
    // Punches still on this device count towards what the employee sees, so the screen matches reality offline.
    const queuedPunches = queued
        .map((punch) => ({
            id: punch.idempotencyKey,
            kind: punch.kind,
            at: new Date(punch.deviceTime),
            queued: true,
        }))
        .sort((a, b) => a.at.getTime() - b.at.getTime());
    const all = [...serverPunches, ...queuedPunches];

    const lastQueued = queuedPunches.at(-1);
    const nextKind: PunchKind = lastQueued ? (lastQueued.kind === "IN" ? "OUT" : "IN") : (data?.nextKind ?? "IN");
    const clockedIn = nextKind === "OUT";
    const hasCompletedOut = all.some((punch) => punch.kind === "OUT");
    // When the app still allows another IN after an OUT, show Clock in — not the disabled day-complete state.
    const dayComplete = Boolean(data && !clockedIn && hasCompletedOut && !data.canPunch);
    const firstIn = all.find((punch) => punch.kind === "IN")?.at ?? null;
    const lastOut = all.findLast((punch) => punch.kind === "OUT")?.at ?? null;
    const worked = workedMinutesOf(all, now);

    const clock = now ? formatClockParts(now) : null;
    const shiftStartLabel = data
        ? formatTime12(istInstant(data.date, ATTENDANCE_POLICY.shiftStart))
        : formatTime12(istInstant("2000-01-01", ATTENDANCE_POLICY.shiftStart));
    const shiftEndLabel = data
        ? formatTime12(istInstant(data.date, ATTENDANCE_POLICY.shiftEnd))
        : formatTime12(istInstant("2000-01-01", ATTENDANCE_POLICY.shiftEnd));
    const progress =
        data && now ? shiftProgressPercent(now, data.date) : 0;
    const chip = data
        ? statusChipOf({ clockedIn, dayComplete, day: data.day })
        : { label: "Not clocked in" as const };

    const busyLabel =
        stage === "locating" ? "Getting your location…" : stage === "saving" ? "Saving…" : null;
    const canAct = Boolean(data?.canPunch) && !dayComplete && !pending;

    return (
        <div className="rounded-[14px] border border-border bg-card p-5 text-card-foreground">
            <DataWrapper
                isLoading={today.isLoading}
                isError={today.isError}
                error={today.error}
                onRetry={() => void today.refetch()}
            >
                {data ? (
                    <div className="flex flex-col gap-5">
                        <div className="flex items-center justify-between gap-3">
                            <span
                                className={cn(
                                    "inline-flex items-center gap-1.5 rounded-md bg-[#f1f3f6] px-2.5 py-1 text-xs font-medium text-muted-foreground dark:bg-[#131c2e]",
                                )}
                            >
                                {chip.working ? (
                                    <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                                ) : null}
                                {chip.label}
                            </span>
                            <span className="text-xs text-muted-foreground tabular-nums">
                                Shift {shiftStartLabel} – {shiftEndLabel}
                            </span>
                        </div>

                        <div className="space-y-1">
                            <p className="flex items-baseline gap-1.5 tabular-nums" aria-live="off">
                                <span className="text-5xl font-semibold tracking-tight sm:text-6xl">
                                    {clock ? clock.time : "--:--"}
                                </span>
                                <span className="text-lg font-medium text-muted-foreground sm:text-xl">
                                    {clock?.period ?? ""}
                                </span>
                            </p>
                            <p className="text-sm text-muted-foreground">
                                {formatDateKey(data.date, "EEEE, dd MMM yyyy")}
                            </p>
                        </div>

                        <div>
                            <div
                                role="img"
                                aria-label={`Shift progress ${Math.round(progress)} percent`}
                                className="h-1.5 overflow-hidden rounded-full bg-muted"
                            >
                                <div
                                    className={cn(
                                        "h-full rounded-full transition-[width]",
                                        clockedIn || dayComplete
                                            ? "bg-emerald-500"
                                            : progress > 0
                                              ? "bg-muted-foreground/25"
                                              : "bg-transparent",
                                    )}
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                            <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground tabular-nums">
                                <span>{shiftStartLabel}</span>
                                <span>{shiftEndLabel}</span>
                            </div>
                        </div>

                        <div className="space-y-3">
                            {dayComplete ? (
                                <Button
                                    size="lg"
                                    disabled
                                    className="h-[52px] w-full rounded-[12px] bg-muted text-base font-semibold text-muted-foreground"
                                >
                                    Clocked out for today
                                </Button>
                            ) : (
                                <Button
                                    size="lg"
                                    className={cn(
                                        "h-[52px] w-full rounded-[12px] text-base font-semibold shadow-none",
                                        clockedIn
                                            ? "bg-[#b42318] text-white hover:bg-[#b42318]/90 dark:bg-[#f87171] dark:text-[#1c0607] dark:hover:bg-[#f87171]/90"
                                            : "bg-emerald-500 text-emerald-950 hover:bg-emerald-500/90 dark:text-[#03140d]",
                                    )}
                                    disabled={!canAct}
                                    onClick={() => void submit(nextKind)}
                                >
                                    {pending ? (
                                        <Loader2Icon className="animate-spin" aria-hidden />
                                    ) : clockedIn ? (
                                        <LogOutIcon aria-hidden />
                                    ) : (
                                        <LogInIcon aria-hidden />
                                    )}
                                    {busyLabel ?? PUNCH_KIND_LABELS[nextKind]}
                                </Button>
                            )}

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
                                className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400"
                            >
                                <CloudOffIcon className="size-3.5 shrink-0" aria-hidden />
                                {online
                                    ? `${queued.length} punch${queued.length === 1 ? "" : "es"} waiting to sync.`
                                    : "Offline — punches sync when you reconnect."}
                            </p>
                        ) : null}

                        {rejected.length > 0 ? (
                            <div
                                role="alert"
                                className="space-y-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
                            >
                                {rejected.map((item, index) => (
                                    <p key={`${item.deviceTime}-${index}`}>
                                        {PUNCH_KIND_LABELS[item.kind]} at {formatTime12(new Date(item.deviceTime))}{" "}
                                        not recorded: {item.message}
                                    </p>
                                ))}
                                <Button type="button" size="sm" variant="outline" onClick={dismissRejected}>
                                    Dismiss
                                </Button>
                            </div>
                        ) : null}

                        <dl className="grid grid-cols-3 gap-2 border-t border-border pt-4 text-center">
                            <Stat label="First in" value={firstIn ? formatTime12(firstIn) : "—"} />
                            <Stat label="Last out" value={lastOut ? formatTime12(lastOut) : "—"} />
                            <Stat label="Worked" value={formatMinutes(worked)} />
                        </dl>
                    </div>
                ) : null}
            </DataWrapper>
        </div>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="px-1">
            <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums">{value}</dd>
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
            <p className={cn(line, "text-muted-foreground")} role="status">
                <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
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
