import type { Metadata } from "next";
import { OrganizationAdmin } from "@/features/organization/components/organization-admin";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Departments & designations" };

export default async function OrganizationPage() {
    await requirePagePermission("department:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Departments &amp; designations</h1>
                <p className="text-sm text-muted-foreground">
                    Maintain the company structure that employees are assigned to.
                </p>
            </div>
            <OrganizationAdmin />
        </div>
    );
}
