import { BASE_ROLE, USER_ROLES, type UserRole } from "@/features/auth/constants";
import type { AccessSubject } from "@/server/access-control/employee-scope";
import { getPermissionsForRoles, type PermissionType } from "@/server/access-control/permissions";

/** The authenticated caller, as resolved from the database for the current request. */
export type Actor = AccessSubject & {
    email: string;
    name: string;
    permissions: ReadonlySet<PermissionType>;
    /** True while the user is on a temporary password; all but the change-password action are blocked. */
    mustChangePassword: boolean;
};

type BuildActorInput = {
    userId: string;
    email: string;
    name: string;
    roles: readonly UserRole[];
    mustChangePassword: boolean;
    employeeId?: string | null;
    headedDepartmentIds?: readonly string[];
    authorisedDepartmentIds?: readonly string[];
};

export function buildActor(input: BuildActorInput): Actor {
    const held = new Set<UserRole>([BASE_ROLE, ...input.roles]);
    const roles = USER_ROLES.filter((role) => held.has(role));
    return {
        userId: input.userId,
        email: input.email,
        name: input.name,
        roles,
        permissions: getPermissionsForRoles(roles),
        mustChangePassword: input.mustChangePassword,
        employeeId: input.employeeId ?? null,
        headedDepartmentIds: input.headedDepartmentIds ?? [],
        authorisedDepartmentIds: input.authorisedDepartmentIds ?? [],
    };
}

export function actorHasPermission(actor: Pick<Actor, "permissions">, permission: PermissionType): boolean {
    return actor.permissions.has(permission);
}
