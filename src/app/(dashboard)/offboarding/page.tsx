import type { Metadata } from "next";
import { MyOffboarding } from "@/features/offboarding/components/my-offboarding";
import { requireActor } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "My offboarding" };
export const dynamic = "force-dynamic";

export default async function OffboardingPage() {
    await requireActor();

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">My offboarding</h1>
                <p className="text-sm text-muted-foreground">Read-only progress on your exit checklist.</p>
            </div>
            <MyOffboarding />
        </div>
    );
}
