import { RoleDashboard } from "@/features/dashboard/components/role-dashboard";
import { requireActor } from "@/server/access-control/guards";
import { getDashboardOverview } from "@/server/services/dashboard";

// Always evaluated at request time: depends on the signed-in user.
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
    const actor = await requireActor();
    const overview = await getDashboardOverview({ actor });

    return <RoleDashboard overview={overview} actorName={actor.name} hasEmployee={Boolean(actor.employeeId)} />;
}
