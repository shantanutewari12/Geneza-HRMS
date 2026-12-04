import type { Metadata } from "next";
import { MyPerformance } from "@/features/performance/components/my-performance";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "My performance" };
export const dynamic = "force-dynamic";

export default async function PerformancePage() {
    await requirePagePermission(["performance:view:self", "performance:manage", "employee:manage"]);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">My performance</h1>
                <p className="text-sm text-muted-foreground">Goals and self-review for the current cycle.</p>
            </div>
            <MyPerformance />
        </div>
    );
}
