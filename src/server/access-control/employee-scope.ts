import type { UserRole } from "@/features/auth/constants";
import {
    getPermissionsForRoles,
    type PermissionScope,
    type ScopedAction,
    type ScopedDomain,
    type ScopedPermission,
} from "@/server/access-control/permissions";

/** Who is asking. Built from the database on every request (never trusted from the client). */
export type AccessSubject = {
    userId: string;
    roles: readonly UserRole[];
    /** The employee record linked to this user, if any. */
    employeeId: string | null;
    /** Departments this user heads. */
    headedDepartmentIds: readonly string[];
    /** Extra departments an HOD was explicitly authorised to access. */
    authorisedDepartmentIds: readonly string[];
};

/** The organisational relationships of the employee whose data is being accessed. */
export type EmployeeTarget = {
    employeeId: string;
    departmentId: string | null;
    managerId: string | null;
    teamLeadId: string | null;
};

/** Describes which employees a list query may return, so a DataStore can translate it into a SQL filter. */
export type EmployeeScope = {
    all: boolean;
    selfEmployeeId: string | null;
    /** Employees whose `managerId` equals this value. */
    managedBy: string | null;
    /** Employees whose `teamLeadId` equals this value. */
    ledBy: string | null;
    departmentIds: string[];
};

const EMPTY_SCOPE: EmployeeScope = {
    all: false,
    selfEmployeeId: null,
    managedBy: null,
    ledBy: null,
    departmentIds: [],
};

function permission(domain: ScopedDomain, action: ScopedAction, scope: PermissionScope): ScopedPermission {
    return `${domain}:${action}:${scope}`;
}

export function resolveEmployeeScope(
    subject: AccessSubject,
    domain: ScopedDomain,
    action: ScopedAction,
): EmployeeScope {
    const granted = getPermissionsForRoles(subject.roles);
    const has = (scope: PermissionScope) => granted.has(permission(domain, action, scope));

    if (has("all")) return { ...EMPTY_SCOPE, all: true };

    const scope: EmployeeScope = { ...EMPTY_SCOPE, departmentIds: [] };
    // Nobody approves their own requests, so "self" only ever applies to viewing.
    if (action === "view" && has("self")) scope.selfEmployeeId = subject.employeeId;
    if (has("department")) {
        scope.departmentIds = [...new Set([...subject.headedDepartmentIds, ...subject.authorisedDepartmentIds])];
    }
    if (subject.employeeId) {
        if (has("team")) {
            scope.managedBy = subject.employeeId;
            if (action === "view") scope.ledBy = subject.employeeId;
        }
        if (has("delegated")) scope.ledBy = subject.employeeId;
    }
    return scope;
}

/** Row-level check for a single employee. Returns false rather than throwing so callers decide how to respond. */
export function canAccessEmployee(
    subject: AccessSubject,
    target: EmployeeTarget,
    domain: ScopedDomain,
    action: ScopedAction,
): boolean {
    const isSelf = subject.employeeId !== null && target.employeeId === subject.employeeId;
    if (action === "approve" && isSelf) return false;

    const scope = resolveEmployeeScope(subject, domain, action);
    if (scope.all) return true;
    if (scope.selfEmployeeId !== null && target.employeeId === scope.selfEmployeeId) return true;
    if (scope.managedBy !== null && target.managerId === scope.managedBy) return true;
    if (scope.ledBy !== null && target.teamLeadId === scope.ledBy) return true;
    return target.departmentId !== null && scope.departmentIds.includes(target.departmentId);
}
