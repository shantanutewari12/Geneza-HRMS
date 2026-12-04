import type { Metadata } from "next";
import { TeamPerformance } from "@/features/performance/components/team-performance";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Team performance" };
export const dynamic = "force-dynamic";

export default async function TeamPerformancePage() {
    await requirePagePermission([
        "performance:manage",
        "employee:manage",
        "employee:view:team",
        "employee:view:department",
        "employee:view:all",
    ]);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Team performance</h1>
                <p className="text-sm text-muted-foreground">Goals and reviews for people in your scope.</p>
            </div>
            <TeamPerformance />
        </div>
    );
}
