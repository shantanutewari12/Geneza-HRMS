import { DatabaseIcon, ServerIcon } from "lucide-react";
import { DataCard } from "@/components/layout/data-card";
import { getDatabaseHealth } from "@/server/database/health-probe";

// Always evaluated at request time: reports live system state.
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
    const database = await getDatabaseHealth();

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Geneza HRMS</h1>
                <p className="text-sm text-muted-foreground">
                    Foundation is in place. Modules appear in the navigation as they are built.
                </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <DataCard
                    title="Database"
                    icon={DatabaseIcon}
                    value={database.status === "up" ? "Connected" : "Unreachable"}
                    description={
                        database.status === "up" ? `${database.latencyMs} ms round trip` : "Check DATABASE_URL"
                    }
                />
                <DataCard
                    title="Application"
                    icon={ServerIcon}
                    value="Running"
                    description={`Node ${process.version}`}
                />
            </div>
        </div>
    );
}
