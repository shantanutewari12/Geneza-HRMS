import type { Metadata } from "next";
import { OrgChart } from "@/features/employees/components/org-chart";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Org chart" };

export default async function OrgChartPage() {
    await requirePagePermission("directory:view");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Org chart</h1>
                <p className="text-sm text-muted-foreground">Who reports to whom across Geneza.</p>
            </div>
            <OrgChart />
        </div>
    );
}
