import type { Metadata } from "next";
import { UsersTable } from "@/features/auth/components/users-table";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Users & roles" };

export default async function UsersPage() {
    const actor = await requirePagePermission("user:manage");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Users &amp; roles</h1>
                <p className="text-sm text-muted-foreground">Manage who can sign in and what they can access.</p>
            </div>
            <UsersTable canManageRoles={actor.permissions.has("role:manage")} currentUserId={actor.userId} />
        </div>
    );
}
