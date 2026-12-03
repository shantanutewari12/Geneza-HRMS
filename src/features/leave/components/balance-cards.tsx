"use client";

import { InfinityIcon } from "lucide-react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Card, CardContent } from "@/components/ui/card";
import { useGetMyBalances } from "@/features/leave/hooks/use-leave";
import type { BalanceView } from "@/server/services/leave";
import { cn } from "@/lib/utils";

const ACCENTS = [
    { bar: "bg-emerald-500", pending: "bg-emerald-500/30", text: "text-emerald-700 dark:text-emerald-400" },
    { bar: "bg-sky-500", pending: "bg-sky-500/30", text: "text-sky-700 dark:text-sky-400" },
    { bar: "bg-violet-500", pending: "bg-violet-500/30", text: "text-violet-700 dark:text-violet-400" },
    { bar: "bg-amber-500", pending: "bg-amber-500/30", text: "text-amber-700 dark:text-amber-400" },
    { bar: "bg-rose-500", pending: "bg-rose-500/30", text: "text-rose-700 dark:text-rose-400" },
] as const;

const days = (value: number) => `${value} ${value === 1 ? "day" : "days"}`;

/** One leave type's balance: what is left, and how the rest of the allowance has been used. */
export function BalanceCard({ balance, index = 0 }: { balance: BalanceView; index?: number }) {
    const accent = ACCENTS[index % ACCENTS.length]!;
    const usedShare = balance.total > 0 ? Math.min(100, (balance.used / balance.total) * 100) : 0;
    const pendingShare = balance.total > 0 ? Math.min(100 - usedShare, (balance.pending / balance.total) * 100) : 0;

    return (
        <Card size="sm" className="gap-0">
            <CardContent className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{balance.name}</p>
                        <p className="text-xs text-muted-foreground">
                            {balance.isPaid ? balance.code : `${balance.code} · Unpaid`}
                        </p>
                    </div>
                    {balance.unlimited ? (
                        <InfinityIcon className={cn("size-5", accent.text)} aria-label="No limit" />
                    ) : null}
                </div>

                {balance.unlimited ? (
                    <div>
                        <p className="text-2xl font-semibold tracking-tight tabular-nums">{balance.used}</p>
                        <p className="text-xs text-muted-foreground">
                            taken this year{balance.pending > 0 ? ` · ${days(balance.pending)} pending` : ""}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="flex items-baseline gap-1.5">
                            <p className={cn("text-2xl font-semibold tracking-tight tabular-nums", accent.text)}>
                                {balance.available}
                            </p>
                            <p className="text-sm text-muted-foreground">of {balance.total} left</p>
                        </div>
                        <div
                            role="img"
                            aria-label={`${days(balance.used)} used, ${days(balance.pending)} pending, ${days(balance.available)} available`}
                            className="flex h-1.5 overflow-hidden rounded-full bg-muted"
                        >
                            <div className={accent.bar} style={{ width: `${usedShare}%` }} />
                            <div className={accent.pending} style={{ width: `${pendingShare}%` }} />
                        </div>
                        <p className="text-xs text-muted-foreground">
                            Used {balance.used}
                            {balance.pending > 0 ? ` · Pending ${balance.pending}` : ""}
                            {balance.carriedForward > 0 ? ` · Carried ${balance.carriedForward}` : ""}
                            {balance.adjustment !== 0
                                ? ` · Adjusted ${balance.adjustment > 0 ? "+" : ""}${balance.adjustment}`
                                : ""}
                        </p>
                    </>
                )}
            </CardContent>
        </Card>
    );
}

/** The signed-in employee's balance for each leave type they can take. */
export function LeaveBalances() {
    const query = useGetMyBalances();
    const balances = query.data?.balances;

    return (
        <DataWrapper
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            isEmpty={balances?.length === 0}
            emptyTitle="No leave types yet"
            emptyDescription="HR has not set up any leave types you can take."
            onRetry={() => void query.refetch()}
        >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {balances?.map((balance, index) => (
                    <BalanceCard key={balance.leaveTypeId} balance={balance} index={index} />
                ))}
            </div>
        </DataWrapper>
    );
}
