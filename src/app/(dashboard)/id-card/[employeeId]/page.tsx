import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { EmployeeIdCardAdmin } from "@/features/id-card/components/employee-id-card-admin";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Employee ID card" };
export const dynamic = "force-dynamic";

export default async function EmployeeIdCardPage({ params }: { params: Promise<{ employeeId: string }> }) {
    await requirePagePermission(["employee:manage", "employee:view:all"]);
    const parsed = z.uuid().safeParse((await params).employeeId);
    if (!parsed.success) notFound();

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Employee ID card</h1>
                <p className="text-sm text-muted-foreground">
                    Preview the card, update blood group or photo, and download the PDF.
                </p>
            </div>
            <EmployeeIdCardAdmin employeeId={parsed.data} />
        </div>
    );
}
