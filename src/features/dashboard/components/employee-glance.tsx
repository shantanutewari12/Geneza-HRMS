"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { PunchCard } from "@/features/attendance/components/punch-card";
import { formatMinutes } from "@/features/attendance/utils/attendance-rules";
import { greetingFor } from "@/features/attendance/utils/clock-card";
import { useAnnouncementUnreadCount } from "@/features/announcements/hooks/use-announcements";
import { ApplyLeaveDialog } from "@/features/leave/components/apply-leave-dialog";
import { LEAVE_DAY_PART_LABELS, type LeaveDayPart } from "@/features/leave/constants";
import { useGetLeaveSnapshot } from "@/features/leave/hooks/use-leave";
import { useGetTimesheetSnapshot } from "@/features/timesheets/hooks/use-timesheet";
import { formatDateKey } from "@/lib/date";
import { useNow } from "@/lib/hooks/use-now";
import { cn } from "@/lib/utils";
import type { DashboardOverview } from "@/server/services/dashboard";

type Balance = {
    leaveTypeId: string;
    code: string;
    name: string;
    available: number;
    unlimited: boolean;
};

type ComingUpItem = {
    key: string;
    title: string;
    detail: string;
    href: string;
    sortKey: string;
};

function matchBalance(balances: readonly Balance[], needles: string[], codes: string[]): Balance | undefined {
    const byCode = balances.find((balance) => codes.includes(balance.code.toUpperCase()));
    if (byCode) return byCode;
    return balances.find((balance) => {
        const name = balance.name.toLowerCase();
        return needles.some((needle) => name.includes(needle));
    });
}

function leaveBalances(balances: readonly Balance[]) {
    const casual = matchBalance(balances, ["casual"], ["CL"]);
    const earned = matchBalance(balances, ["earned", "privilege", "annual"], ["EL", "PL", "AL"]);
    const sick = matchBalance(balances, ["sick"], ["SL"]);
    const picked = [casual, earned, sick].filter(Boolean) as Balance[];
    if (picked.length > 0) {
        return {
            casual: casual ?? null,
            earned: earned ?? null,
            sick: sick ?? null,
        };
    }
    // Fall back to the first available types when CL/EL/SL names are not set up.
    return {
        casual: balances[0] ?? null,
        earned: balances[1] ?? null,
        sick: balances[2] ?? null,
    };
}

function comingUpDetail(leave: {
    startDate: string;
    endDate: string;
    dayPart: LeaveDayPart;
}): string {
    if (leave.startDate === leave.endDate) {
        const date = formatDateKey(leave.startDate, "EEE, dd MMM");
        return leave.dayPart === "FULL" ? date : `${date} · ${LEAVE_DAY_PART_LABELS[leave.dayPart]}`;
    }
    const sameMonth = leave.startDate.slice(0, 7) === leave.endDate.slice(0, 7);
    const from = formatDateKey(leave.startDate, sameMonth ? "dd" : "dd MMM");
    return `${from} – ${formatDateKey(leave.endDate, "dd MMM")}`;
}

function GlanceLinkCard({
    href,
    title,
    children,
    className,
}: {
    href: string;
    title: string;
    children: ReactNode;
    className?: string;
}) {
    return (
        <Link
            href={href}
            className={cn(
                "block rounded-[14px] border border-border bg-card p-5 text-card-foreground transition-colors hover:bg-muted/40",
                className,
            )}
        >
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <div className="mt-3">{children}</div>
        </Link>
    );
}

/** Employee self-service glance: greeting, clock card, leave/timesheet/announcements, month stats, coming up. */
export function EmployeeGlance({
    overview,
    actorName,
}: {
    overview: DashboardOverview["employee"];
    actorName: string;
}) {
    const now = useNow(60_000);
    const [leaveOpen, setLeaveOpen] = useState(false);
    const leaveQuery = useGetLeaveSnapshot();
    const timesheetQuery = useGetTimesheetSnapshot();
    const announcementsQuery = useAnnouncementUnreadCount();

    const firstName = actorName.trim().split(/\s+/)[0] ?? actorName;
    const greeting = now ? greetingFor(now) : "Hello";
    const longDate = now
        ? new Intl.DateTimeFormat("en-GB", {
              weekday: "long",
              day: "2-digit",
              month: "long",
              year: "numeric",
              timeZone: "Asia/Kolkata",
          }).format(now)
        : "\u00a0";

    const balances = leaveBalances(leaveQuery.data?.balances ?? []);
    const timesheetMinutes = timesheetQuery.data?.totalMinutes ?? 0;
    const timesheetOpen = Boolean(timesheetQuery.data?.period);
    const unread = announcementsQuery.data?.unread ?? 0;
    const summary = overview.attendanceSummary;
    const monthLabel = overview.month
        ? formatDateKey(`${overview.month}-01`, "MMM yyyy")
        : "";

    const comingUp = useMemo(() => {
        const items: ComingUpItem[] = [];
        for (const holiday of overview.upcomingHolidays) {
            items.push({
                key: `holiday-${holiday.date}`,
                title: holiday.name,
                detail: `${formatDateKey(holiday.date, "EEE, dd MMM")} · Holiday`,
                href: "/calendar",
                sortKey: holiday.date,
            });
        }
        for (const leave of leaveQuery.data?.upcoming ?? []) {
            if (leave.isSelf) continue;
            items.push({
                key: `leave-${leave.requestId}`,
                title: `${leave.employeeName.split(/\s+/)[0] ?? leave.employeeName} is out`,
                detail: comingUpDetail(leave),
                href: "/leave",
                sortKey: leave.startDate,
            });
        }
        items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
        return items.slice(0, 3);
    }, [overview.upcomingHolidays, leaveQuery.data?.upcoming]);

    const balanceCell = (balance: Balance | null, fallbackLabel: string) => (
        <div className="min-w-0 text-center">
            <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                {balance?.unlimited ? "∞" : (balance?.available ?? "—")}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {balance?.name?.replace(/\s+leave$/i, "") || fallbackLabel}
            </p>
        </div>
    );

    return (
        <div className="mx-auto max-w-[1160px] space-y-5 px-6 py-7 md:px-10">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                        {greeting}, {firstName}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">{longDate}</p>
                </div>
                <button
                    type="button"
                    onClick={() => setLeaveOpen(true)}
                    className={cn(buttonVariants({ variant: "outline" }), "shrink-0 self-start")}
                >
                    Apply for leave
                </button>
            </div>

            <div className="grid items-start gap-5 lg:grid-cols-[372px_1fr]">
                <PunchCard />

                <div className="grid gap-5">
                    <div className="grid gap-5 sm:grid-cols-3">
                        <GlanceLinkCard href="/leave" title="Leave balance">
                            <div className="grid grid-cols-3 gap-2">
                                {balanceCell(balances.casual, "Casual")}
                                {balanceCell(balances.earned, "Earned")}
                                {balanceCell(balances.sick, "Sick")}
                            </div>
                        </GlanceLinkCard>

                        <GlanceLinkCard
                            href="/timesheet"
                            title={timesheetOpen ? "Timesheet · open" : "Timesheet"}
                        >
                            <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                                {formatMinutes(timesheetMinutes)}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">Logged this period</p>
                        </GlanceLinkCard>

                        <GlanceLinkCard href="/announcements" title="Announcements">
                            <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                                {unread}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">Unread notices</p>
                        </GlanceLinkCard>
                    </div>

                    {summary ? (
                        <Link
                            href="/attendance"
                            className="block rounded-[14px] border border-border bg-card p-5 text-card-foreground transition-colors hover:bg-muted/40"
                        >
                            <p className="text-sm font-medium text-muted-foreground">
                                This month · {monthLabel}
                            </p>
                            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 sm:divide-x sm:divide-border">
                                <MonthStat value={summary.present} label="Present" />
                                <MonthStat value={summary.late} label="Late" />
                                <MonthStat value={summary.onLeave} label="On leave" />
                                <MonthStat value={summary.absent} label="Absent" />
                            </div>
                        </Link>
                    ) : null}

                    <div className="rounded-[14px] border border-border bg-card p-5 text-card-foreground">
                        <p className="text-sm font-medium text-muted-foreground">Coming up</p>
                        {comingUp.length === 0 ? (
                            <p className="mt-3 text-sm text-muted-foreground">Nothing scheduled soon.</p>
                        ) : (
                            <ul className="mt-1">
                                {comingUp.map((item) => (
                                    <li key={item.key} className="border-t border-border first:border-t-0">
                                        <Link
                                            href={item.href}
                                            className="flex items-baseline justify-between gap-3 py-3 text-sm transition-colors hover:text-foreground"
                                        >
                                            <span className="min-w-0 truncate font-medium">{item.title}</span>
                                            <span className="shrink-0 text-muted-foreground tabular-nums">
                                                {item.detail}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </div>

            <ApplyLeaveDialog open={leaveOpen} onClose={() => setLeaveOpen(false)} />
        </div>
    );
}

function MonthStat({ value, label }: { value: number; label: string }) {
    return (
        <div className="text-center sm:px-3">
            <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
        </div>
    );
}
