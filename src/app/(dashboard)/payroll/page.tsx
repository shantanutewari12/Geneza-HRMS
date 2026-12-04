import type { Metadata } from "next";
import { MyPayslips } from "@/features/payroll/components/my-payslips";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "My payslips" };
export const dynamic = "force-dynamic";

export default async function MyPayrollPage() {
    const actor = await requirePagePermission("payroll:view:self");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">My payslips</h1>
                <p className="text-sm text-muted-foreground">
                    View published payslips, salary breakup, and download PDFs.
                </p>
            </div>
            {actor.employeeId ? (
                <MyPayslips />
            ) : (
                <p className="rounded-lg border p-6 text-sm text-muted-foreground">
                    Your account is not linked to an employee record, so there are no payslips to show. Ask HR to link
                    it.
                </p>
            )}
        </div>
    );
}
