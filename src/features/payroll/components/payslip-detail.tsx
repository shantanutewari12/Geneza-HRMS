"use client";

import { DownloadIcon } from "lucide-react";
import { StatusBadge } from "@/components/layout/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { formatMoney } from "@/features/payroll/utils/payroll-format";
import { cn } from "@/lib/utils";
import type { PayslipView } from "@/server/services/payroll";

const BREAKDOWN: { key: keyof PayslipView; label: string }[] = [
    { key: "basic", label: "Basic" },
    { key: "hra", label: "HRA" },
    { key: "allowances", label: "Allowances" },
    { key: "bonus", label: "Bonus" },
    { key: "exGratia", label: "Ex-gratia" },
    { key: "deductions", label: "Deductions" },
    { key: "gross", label: "Gross" },
    { key: "net", label: "Net" },
];

/** Shared payslip amounts + optional download for a published (or admin-visible) slip. */
export function PayslipDetail({ payslip, showDownload = true }: { payslip: PayslipView; showDownload?: boolean }) {
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-lg font-semibold tracking-tight">{payslip.period.label}</p>
                    {payslip.employeeName ? (
                        <p className="text-sm text-muted-foreground">
                            {payslip.employeeName}
                            {payslip.employeeCode ? ` · ${payslip.employeeCode}` : ""}
                        </p>
                    ) : null}
                </div>
                <div className="flex items-center gap-2">
                    <StatusBadge status={payslip.status} />
                    {showDownload ? (
                        <a
                            href={`/api/payroll/payslips/${payslip.id}/download`}
                            rel="noopener"
                            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                        >
                            <DownloadIcon /> Download PDF
                        </a>
                    ) : null}
                </div>
            </div>

            <dl className="grid gap-2 sm:grid-cols-2">
                {BREAKDOWN.map(({ key, label }) => {
                    const value = payslip[key];
                    if (typeof value !== "number") return null;
                    if ((key === "bonus" || key === "exGratia") && value === 0) return null;
                    return (
                        <div
                            key={key}
                            className="flex items-baseline justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                        >
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="font-medium tabular-nums">{formatMoney(value, payslip.currency)}</dd>
                        </div>
                    );
                })}
            </dl>

            {payslip.notes ? (
                <p className="text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">Notes: </span>
                    {payslip.notes}
                </p>
            ) : null}
        </div>
    );
}
