"use client";

import { CalendarClockIcon, PlaneIcon } from "lucide-react";
import Link from "next/link";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetLeaveSnapshot } from "@/features/leave/hooks/use-leave";
import { formatLeavePeriod } from "@/features/leave/utils/leave-format";
import { cn } from "@/lib/utils";

const UPCOMING_LIMIT = 5;

/** Dashboard card: my balances, requests waiting for me, and who is out over the next two weeks. */
export function LeaveSnapshot() {
    const query = useGetLeaveSnapshot();
    const data = query.data;
    const myPendingDays = data?.balances.reduce((sum, balance) => sum + balance.pending, 0) ?? 0;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Leave</CardTitle>
                <CardDescription>Your balance and who is out soon.</CardDescription>
                <CardAction>
                    <Link href="/leave" className={buttonVariants({ variant: "outline", size: "sm" })}>
                        <PlaneIcon /> Apply
                    </Link>
                </CardAction>
            </CardHeader>
            <CardContent>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    onRetry={() => void query.refetch()}
                >
                    {data ? (
                        <div className="grid gap-5 md:grid-cols-3">
                            <section aria-labelledby="leave-balance" className="space-y-2">
                                <h3 id="leave-balance" className="text-xs font-semibold tracking-wide uppercase">
                                    My balance
                                </h3>
                                {data.balances.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">No leave types set up for you yet.</p>
                                ) : (
                                    <ul className="space-y-1.5">
                                        {data.balances.map((balance) => (
                                            <li
                                                key={balance.leaveTypeId}
                                                className="flex items-baseline justify-between gap-2 text-sm"
                                            >
                                                <span className="truncate">{balance.name}</span>
                                                <span className="font-semibold tabular-nums">
                                                    {balance.unlimited ? "No limit" : `${balance.available} left`}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {myPendingDays > 0 ? (
                                    <p className="text-xs text-amber-700 dark:text-amber-400">
                                        {myPendingDays} {myPendingDays === 1 ? "day" : "days"} waiting for approval
                                    </p>
                                ) : null}
                            </section>

                            <section aria-labelledby="leave-approvals" className="space-y-2">
                                <h3 id="leave-approvals" className="text-xs font-semibold tracking-wide uppercase">
                                    Waiting for you
                                </h3>
                                {data.pendingApprovals === null ? (
                                    <p className="text-sm text-muted-foreground">You do not approve leave.</p>
                                ) : (
                                    <>
                                        <p className="text-3xl font-semibold tracking-tight tabular-nums">
                                            {data.pendingApprovals}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {data.pendingApprovals === 1 ? "request" : "requests"} to review
                                        </p>
                                        <Link
                                            href="/leave/team"
                                            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-1")}
                                        >
                                            Review
                                        </Link>
                                    </>
                                )}
                            </section>

                            <section aria-labelledby="leave-upcoming" className="space-y-2">
                                <h3 id="leave-upcoming" className="text-xs font-semibold tracking-wide uppercase">
                                    Out in the next two weeks
                                </h3>
                                {data.upcoming.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">Nobody is out.</p>
                                ) : (
                                    <ul className="space-y-2">
                                        {data.upcoming.slice(0, UPCOMING_LIMIT).map((leave) => (
                                            <li key={leave.requestId} className="flex items-start gap-2 text-sm">
                                                <CalendarClockIcon
                                                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                                                    aria-hidden
                                                />
                                                <div className="min-w-0">
                                                    <p className="truncate font-medium">
                                                        {leave.isSelf ? "You" : leave.employeeName}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground tabular-nums">
                                                        {formatLeavePeriod(leave)}
                                                    </p>
                                                </div>
                                            </li>
                                        ))}
                                        {data.upcoming.length > UPCOMING_LIMIT ? (
                                            <li className="text-xs text-muted-foreground">
                                                +{data.upcoming.length - UPCOMING_LIMIT} more
                                            </li>
                                        ) : null}
                                    </ul>
                                )}
                            </section>
                        </div>
                    ) : null}
                </DataWrapper>
            </CardContent>
        </Card>
    );
}
