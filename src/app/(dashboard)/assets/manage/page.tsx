import type { Metadata } from "next";
import { AssetsManage } from "@/features/assets/components/assets-manage";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Asset inventory" };
export const dynamic = "force-dynamic";

export default async function AssetsManagePage() {
    await requirePagePermission("asset:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Asset inventory</h1>
                <p className="text-sm text-muted-foreground">Manage company assets and assignments.</p>
            </div>
            <AssetsManage />
        </div>
    );
}
