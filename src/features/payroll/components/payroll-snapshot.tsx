"use client";

import { WalletIcon } from "lucide-react";
import Link from "next/link";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetPayrollSnapshot } from "@/features/payroll/hooks/use-payroll";
import { formatMoney } from "@/features/payroll/utils/payroll-format";

/** Dashboard card: latest published payslip for the signed-in employee. */
export function PayrollSnapshot() {
    const query = useGetPayrollSnapshot();
    const latest = query.data?.latest;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Payroll</CardTitle>
                <CardDescription>Your latest published payslip.</CardDescription>
                <CardAction>
                    <Link href="/payroll" className={buttonVariants({ variant: "outline", size: "sm" })}>
                        <WalletIcon /> Payslips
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
                    {latest ? (
                        <div className="space-y-2">
                            <p className="text-sm text-muted-foreground">{latest.period.label}</p>
                            <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge status={latest.status} />
                                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                                    {formatMoney(latest.net, latest.currency)}
                                </span>
                            </div>
                            <p className="text-xs text-muted-foreground">Net pay</p>
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">No published payslips yet.</p>
                    )}
                </DataWrapper>
            </CardContent>
        </Card>
    );
}
