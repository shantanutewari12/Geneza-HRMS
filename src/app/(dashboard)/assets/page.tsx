import type { Metadata } from "next";
import { MyAssets } from "@/features/assets/components/my-assets";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "My assets" };
export const dynamic = "force-dynamic";

export default async function AssetsPage() {
    await requirePagePermission(["asset:view:self", "asset:manage"]);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">My assets</h1>
                <p className="text-sm text-muted-foreground">Equipment assigned to you.</p>
            </div>
            <MyAssets />
        </div>
    );
}
