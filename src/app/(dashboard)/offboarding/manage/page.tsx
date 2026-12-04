import type { Metadata } from "next";
import { OffboardingManage } from "@/features/offboarding/components/offboarding-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Offboarding" };
export const dynamic = "force-dynamic";

export default async function OffboardingManagePage() {
    await requirePagePermission(["employee:manage", "onboarding:manage"]);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Offboarding</h1>
                <p className="text-sm text-muted-foreground">Exit checklists and employee status handoff.</p>
            </div>
            <OffboardingManage />
        </div>
    );
}
