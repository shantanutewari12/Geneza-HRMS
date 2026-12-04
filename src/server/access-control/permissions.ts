import { BASE_ROLE, USER_ROLES, type UserRole } from "@/features/auth/constants";

/**
 * Permissions are `domain:action[:scope]` strings. Pure module (no I/O) so it can be shared with the UI for
 * navigation hints, but the authoritative checks always run on the server.
 */

export type ScopedDomain = "employee" | "attendance" | "leave" | "timesheet";
export type ScopedAction = "view" | "approve";
/** self: own record, team: assigned reports/led members, delegated: led members (approvals), department, all. */
export type PermissionScope = "self" | "team" | "delegated" | "department" | "all";

export type ScopedPermission = `${ScopedDomain}:${ScopedAction}:${PermissionScope}`;

export const UNSCOPED_PERMISSIONS = [
    // employees
    "directory:view",
    "employee:manage",
    "employee:view:sensitive",
    "document:manage",
    "onboarding:manage",
    // attendance
    "attendance:punch",
    "attendance:request-correction",
    "attendance:correct",
    // leave
    "leave:apply",
    "leave:override",
    "leave:manage-types",
    // timesheets
    "timesheet:submit",
    "timesheet:manage",
    // payroll
    "payroll:view:self",
    "payroll:view:all",
    "payroll:manage",
    "payroll:publish",
    // communication
    "announcement:view",
    "announcement:manage",
    "calendar:manage",
    // helpdesk & assets
    "helpdesk:create",
    "helpdesk:manage",
    "asset:view:self",
    "asset:manage",
    // performance
    "performance:view:self",
    "performance:manage",
    // reports
    "report:view:team",
    "report:view:department",
    "report:view:all",
    "report:view:payroll",
    // AI assistant
    "ai:ask",
    "ai:manage-documents",
    // administration
    "department:manage",
    "user:manage",
    "role:manage",
    "audit:view",
    "system:configure",
] as const;

const SCOPED_PERMISSION_LIST = (["employee", "attendance", "leave", "timesheet"] as const).flatMap((domain) =>
    (["view", "approve"] as const).flatMap((action) =>
        (["self", "team", "delegated", "department", "all"] as const).map(
            (scope): ScopedPermission => `${domain}:${action}:${scope}`,
        ),
    ),
);

export type UnscopedPermission = (typeof UNSCOPED_PERMISSIONS)[number];
export type PermissionType = UnscopedPermission | ScopedPermission;

export const PERMISSIONS: readonly PermissionType[] = [...UNSCOPED_PERMISSIONS, ...SCOPED_PERMISSION_LIST];

const SELF_SERVICE: PermissionType[] = [
    "directory:view",
    "employee:view:self",
    "attendance:view:self",
    "attendance:punch",
    "attendance:request-correction",
    "leave:view:self",
    "leave:apply",
    "timesheet:view:self",
    "timesheet:submit",
    "payroll:view:self",
    "announcement:view",
    "helpdesk:create",
    "asset:view:self",
    "performance:view:self",
    "ai:ask",
];

export const ROLE_PERMISSIONS: Record<UserRole, readonly PermissionType[]> = {
    EMPLOYEE: SELF_SERVICE,

    TEAM_LEAD: [
        "employee:view:team",
        "attendance:view:team",
        "leave:view:team",
        "timesheet:view:team",
        "leave:approve:delegated",
        "timesheet:approve:delegated",
        "report:view:team",
    ],

    // HOD / Manager: their direct reports (team) plus every department they head (department).
    MANAGER: [
        "employee:view:team",
        "employee:view:department",
        "attendance:view:team",
        "attendance:view:department",
        "leave:view:team",
        "leave:view:department",
        "timesheet:view:team",
        "timesheet:view:department",
        "leave:approve:team",
        "leave:approve:department",
        "timesheet:approve:team",
        "timesheet:approve:department",
        "report:view:team",
        "report:view:department",
    ],

    // Sees the whole company; approves for direct reports (the managers) and any department they head.
    CTO: [
        "employee:view:all",
        "attendance:view:all",
        "leave:view:all",
        "timesheet:view:all",
        "leave:approve:team",
        "leave:approve:department",
        "timesheet:approve:team",
        "timesheet:approve:department",
        "report:view:all",
    ],
    HR: [
        "employee:view:all",
        "employee:manage",
        "employee:view:sensitive",
        "document:manage",
        "onboarding:manage",
        "attendance:view:all",
        "attendance:correct",
        "leave:view:all",
        "leave:approve:all",
        "leave:override",
        "leave:manage-types",
        "timesheet:view:all",
        "timesheet:manage",
        "announcement:manage",
        "calendar:manage",
        "helpdesk:manage",
        "asset:manage",
        "performance:manage",
        "report:view:all",
        "ai:manage-documents",
        "department:manage",
    ],

    // Payroll data is deliberately NOT part of HR or SUPER_ADMIN.
    PAYROLL_ADMIN: [
        "employee:view:all",
        "payroll:view:all",
        "payroll:manage",
        "payroll:publish",
        "report:view:payroll",
    ],

    SUPER_ADMIN: [
        "employee:view:all",
        "user:manage",
        "role:manage",
        "audit:view",
        "system:configure",
        "department:manage",
        "announcement:manage",
        "calendar:manage",
        "helpdesk:manage",
        "asset:manage",
        "performance:manage",
        "report:view:all",
        "ai:manage-documents",
    ],
};

/** Union of the permissions of every role, plus the implied EMPLOYEE base role. */
export function getPermissionsForRoles(roles: readonly UserRole[]): ReadonlySet<PermissionType> {
    const permissions = new Set<PermissionType>();
    const effective = new Set<UserRole>([BASE_ROLE, ...roles]);
    for (const role of USER_ROLES) {
        if (!effective.has(role)) continue;
        for (const permission of ROLE_PERMISSIONS[role]) permissions.add(permission);
    }
    return permissions;
}

type RoleHolder = { roles: readonly UserRole[] };

export function hasPermission(subject: RoleHolder, permission: PermissionType): boolean {
    return getPermissionsForRoles(subject.roles).has(permission);
}

export function hasAnyPermission(subject: RoleHolder, permissions: readonly PermissionType[]): boolean {
    const granted = getPermissionsForRoles(subject.roles);
    return permissions.some((permission) => granted.has(permission));
}
