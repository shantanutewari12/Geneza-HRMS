import type { Metadata } from "next";
import { MyIdCard } from "@/features/id-card/components/my-id-card";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Digital ID card" };
export const dynamic = "force-dynamic";

export default async function IdCardPage() {
    const actor = await requirePagePermission("employee:view:self");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Digital ID card</h1>
                <p className="text-sm text-muted-foreground">
                    Preview your Geneza employee ID card and download a PDF copy.
                </p>
            </div>
            {actor.employeeId ? (
                <MyIdCard />
            ) : (
                <p className="rounded-lg border p-6 text-sm text-muted-foreground">
                    Your account is not linked to an employee record, so there is no ID card to show.
                </p>
            )}
        </div>
    );
}
