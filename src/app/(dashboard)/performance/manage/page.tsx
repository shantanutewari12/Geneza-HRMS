import type { Metadata } from "next";
import { PerformanceManage } from "@/features/performance/components/performance-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Performance cycles" };
export const dynamic = "force-dynamic";

export default async function PerformanceManagePage() {
    await requirePagePermission(["performance:manage", "employee:manage"]);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Performance cycles</h1>
                <p className="text-sm text-muted-foreground">Open and close quarterly goal cycles.</p>
            </div>
            <PerformanceManage />
        </div>
    );
}
