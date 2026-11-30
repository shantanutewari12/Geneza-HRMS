import "server-only";
import { redirect } from "next/navigation";
import type { Actor } from "@/server/access-control/actor";
import { getCurrentActor } from "@/server/access-control/current-actor";
import type { PermissionType } from "@/server/access-control/permissions";

/** For server components: the signed-in actor, or a redirect to /login. */
export async function requireActor(): Promise<Actor> {
    const actor = await getCurrentActor();
    if (!actor) redirect("/login");
    return actor;
}

/** For page-level protection. Any-of semantics. Redirects to /forbidden rather than rendering the page. */
export async function requirePagePermission(permission: PermissionType | readonly PermissionType[]): Promise<Actor> {
    const actor = await requireActor();
    const required = Array.isArray(permission) ? permission : [permission];
    if (!required.some((item: PermissionType) => actor.permissions.has(item))) redirect("/forbidden");
    return actor;
}
