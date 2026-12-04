import type { Metadata } from "next";
import { PayrollManage } from "@/features/payroll/components/payroll-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Payroll admin" };
export const dynamic = "force-dynamic";

export default async function PayrollManagePage() {
    await requirePagePermission("payroll:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Payroll admin</h1>
                <p className="text-sm text-muted-foreground">
                    Open monthly periods, upload payslip PDFs with salary amounts, and publish for employees.
                </p>
            </div>
            <PayrollManage />
        </div>
    );
}
