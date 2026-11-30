import { ShieldAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireActor } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Access denied" };

export default async function ForbiddenPage() {
    await requireActor();

    return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <ShieldAlertIcon className="size-10 text-muted-foreground" aria-hidden />
            <h1 className="text-xl font-semibold tracking-tight">Access denied</h1>
            <p className="max-w-sm text-sm text-muted-foreground">
                You do not have permission to view this page. If you think this is a mistake, contact HR.
            </p>
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
                Back to dashboard
            </Link>
        </div>
    );
}
