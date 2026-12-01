import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { EmployeeProfile } from "@/features/employees/components/employee-profile";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Employee profile" };

export default async function EmployeeProfilePage({ params }: { params: Promise<{ id: string }> }) {
    await requirePagePermission("directory:view");
    const parsed = z.uuid().safeParse((await params).id);
    // Access to the record itself is enforced by the server action; this only rejects malformed ids early.
    if (!parsed.success) notFound();

    return <EmployeeProfile employeeId={parsed.data} />;
}
