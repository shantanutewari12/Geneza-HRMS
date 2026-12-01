import "server-only";
import { cache } from "react";
import { auth } from "@/lib/next-auth/auth";
import { buildActor, type Actor } from "@/server/access-control/actor";
import { findActorEmployeeContext } from "@/server/database/data-store/employees";
import { findUserById } from "@/server/database/data-store/users";

/**
 * Resolves the signed-in user from the database for this request (memoised per request).
 * The JWT only proves identity: deactivated users, revoked sessions (tokenVersion mismatch) and current roles are
 * all decided here, so access changes take effect immediately.
 *
 * It also resolves the linked employee record and the departments this user heads, which drive contextual
 * (team / department) permissions.
 */
export const getCurrentActor = cache(async (): Promise<Actor | null> => {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return null;

    const user = await findUserById(userId);
    if (!user || !user.isActive || user.tokenVersion !== session.user.tokenVersion) return null;

    const { employeeId, headedDepartmentIds } = await findActorEmployeeContext(user.id);

    return buildActor({
        userId: user.id,
        email: user.email,
        name: user.name,
        roles: user.roles,
        mustChangePassword: user.mustChangePassword,
        employeeId,
        headedDepartmentIds,
    });
});
