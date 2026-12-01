"use client";

import { CloudOffIcon, LogInIcon, LogOutIcon, Loader2Icon } from "lucide-react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DayStatusBadge } from "@/features/attendance/components/day-status";
import { PUNCH_KIND_LABELS, type PunchKind } from "@/features/attendance/constants";
import { useGetToday } from "@/features/attendance/hooks/use-attendance";
import { usePunch } from "@/features/attendance/hooks/use-punch";
import { buildSessions, formatMinutes, workedMinutesOf } from "@/features/attendance/utils/attendance-rules";
import { formatDateKey, formatTime } from "@/lib/date";
import { useNow } from "@/lib/hooks/use-now";

/** Today's attendance: the clock in / clock out button, live worked time and the day's punches. */
export function PunchCard() {
    const today = useGetToday();
    const { queued, pending, online, submit, rejected, dismissRejected } = usePunch();
    const now = useNow(1000);
    const data = today.data;

    const serverPunches = (data?.punches ?? []).map((punch) => ({
        id: punch.id,
        kind: punch.kind,
        at: new Date(punch.punchedAt),
        queued: false,
        needsReview: punch.needsReview,
    }));
    // Punches still on this device count towards what the employee sees, so the screen matches reality offline.
    const queuedPunches = queued
        .map((punch) => ({
            id: punch.idempotencyKey,
            kind: punch.kind,
            at: new Date(punch.deviceTime),
            queued: true,
            needsReview: false,
        }))
        .sort((a, b) => a.at.getTime() - b.at.getTime());
    const all = [...serverPunches, ...queuedPunches];

    const lastQueued = queuedPunches.at(-1);
    const nextKind: PunchKind = lastQueued ? (lastQueued.kind === "IN" ? "OUT" : "IN") : (data?.nextKind ?? "IN");
    const clockedIn = nextKind === "OUT";
    const openSince = clockedIn ? buildSessions(all).openSince : null;
    const worked = workedMinutesOf(all, now);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Today</CardTitle>
                <CardDescription>{data ? formatDateKey(data.date) : "\u00a0"}</CardDescription>
            </CardHeader>
            <CardContent>
                <DataWrapper
                    isLoading={today.isLoading}
                    isError={today.isError}
                    error={today.error}
                    onRetry={() => void today.refetch()}
                >
                    {data ? (
                        <div className="space-y-5">
                            <div className="flex flex-col items-center gap-1 text-center">
                                <p className="text-4xl font-semibold tracking-tight tabular-nums" aria-live="off">
                                    {now ? `${formatTime(now)}` : "--:--"}
                                    <span className="ml-1 text-base font-normal text-muted-foreground">IST</span>
                                </p>
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    {clockedIn ? (
                                        <Badge
                                            variant="secondary"
                                            className="bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400"
                                        >
                                            Clocked in
                                        </Badge>
                                    ) : (
                                        <DayStatusBadge status={data.day.status} />
                                    )}
                                    {clockedIn && openSince ? <span>In since {formatTime(openSince)}</span> : null}
                                </div>
                            </div>

                            <Button
                                size="lg"
                                variant={clockedIn ? "outline" : "default"}
                                className="h-14 w-full text-base"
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
                                {PUNCH_KIND_LABELS[nextKind]}
                            </Button>

                            {!online || queued.length > 0 ? (
                                <p
                                    role="status"
                                    className="flex items-center gap-2 rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400"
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
                                    className="space-y-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
                                >
                                    {rejected.map((item, index) => (
                                        <p key={`${item.deviceTime}-${index}`}>
                                            Your {PUNCH_KIND_LABELS[item.kind].toLowerCase()} at{" "}
                                            {formatTime(new Date(item.deviceTime))} was not recorded: {item.message} You
                                            can ask HR to fix the day with a correction request.
                                        </p>
                                    ))}
                                    <Button type="button" size="sm" variant="outline" onClick={dismissRejected}>
                                        Dismiss
                                    </Button>
                                </div>
                            ) : null}

                            {data.day.status === "HOLIDAY" || data.day.status === "WEEKEND" ? (
                                <p className="text-center text-sm text-muted-foreground">
                                    {data.day.holidayName ?? "Today is a weekly off"}. Hours you punch are still
                                    recorded.
                                </p>
                            ) : null}

                            <dl className="grid grid-cols-3 gap-2 text-center">
                                <div>
                                    <dt className="text-xs text-muted-foreground uppercase">First in</dt>
                                    <dd className="font-medium tabular-nums">
                                        {all.find((punch) => punch.kind === "IN")
                                            ? formatTime(all.find((punch) => punch.kind === "IN")?.at)
                                            : "—"}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground uppercase">Last out</dt>
                                    <dd className="font-medium tabular-nums">
                                        {all.findLast((punch) => punch.kind === "OUT")
                                            ? formatTime(all.findLast((punch) => punch.kind === "OUT")?.at)
                                            : "—"}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground uppercase">Worked</dt>
                                    <dd className="font-medium tabular-nums">{formatMinutes(worked)}</dd>
                                </div>
                            </dl>

                            {all.length > 0 ? (
                                <ol className="space-y-1.5 border-t pt-3 text-sm">
                                    {all.map((punch) => (
                                        <li key={punch.id} className="flex items-center justify-between gap-2">
                                            <span className="flex items-center gap-2">
                                                {punch.kind === "IN" ? (
                                                    <LogInIcon className="size-3.5 text-emerald-600" aria-hidden />
                                                ) : (
                                                    <LogOutIcon
                                                        className="size-3.5 text-muted-foreground"
                                                        aria-hidden
                                                    />
                                                )}
                                                {PUNCH_KIND_LABELS[punch.kind]}
                                            </span>
                                            <span className="flex items-center gap-2">
                                                {punch.queued ? <Badge variant="outline">Waiting to sync</Badge> : null}
                                                {punch.needsReview ? (
                                                    <Badge variant="outline">HR will review</Badge>
                                                ) : null}
                                                <span className="tabular-nums">{formatTime(punch.at)}</span>
                                            </span>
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
