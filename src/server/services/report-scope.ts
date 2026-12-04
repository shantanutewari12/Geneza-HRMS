import "server-only";
import type { Actor } from "@/server/access-control/actor";
import type { EmployeeScope } from "@/server/access-control/employee-scope";
import { ForbiddenError } from "@/lib/errors";

const EMPTY_SCOPE: EmployeeScope = {
    all: false,
    selfEmployeeId: null,
    managedBy: null,
    ledBy: null,
    departmentIds: [],
};

/** Maps report:view:* permissions onto an employee scope for aggregations. */
export function resolveReportScope(actor: Actor): EmployeeScope {
    if (actor.permissions.has("report:view:all")) {
        return { ...EMPTY_SCOPE, all: true };
    }

    const scope: EmployeeScope = { ...EMPTY_SCOPE, departmentIds: [] };
    if (actor.permissions.has("report:view:department")) {
        scope.departmentIds = [...new Set([...actor.headedDepartmentIds, ...actor.authorisedDepartmentIds])];
    }
    if (actor.permissions.has("report:view:team") && actor.employeeId) {
        scope.managedBy = actor.employeeId;
        scope.ledBy = actor.employeeId;
    }
    return scope;
}

export function requireReportView(actor: Actor) {
    const allowed = ["report:view:team", "report:view:department", "report:view:all"] as const;
    if (!allowed.some((permission) => actor.permissions.has(permission))) {
        throw new ForbiddenError("You do not have permission to view reports.");
    }
}

export function requirePayrollReport(actor: Actor) {
    if (!actor.permissions.has("report:view:payroll")) {
        throw new ForbiddenError("You do not have permission to view payroll reports.");
    }
}

export function canViewEmployeeDistribution(actor: Actor): boolean {
    return (
        actor.permissions.has("report:view:department") ||
        actor.permissions.has("report:view:all") ||
        actor.permissions.has("employee:view:all")
    );
}

export function resolveEmployeeDistributionScope(actor: Actor): EmployeeScope {
    if (actor.permissions.has("employee:view:all") || actor.permissions.has("report:view:all")) {
        return { ...EMPTY_SCOPE, all: true };
    }
    const scope: EmployeeScope = { ...EMPTY_SCOPE, departmentIds: [] };
    if (actor.permissions.has("report:view:department") || actor.permissions.has("employee:view:department")) {
        scope.departmentIds = [...new Set([...actor.headedDepartmentIds, ...actor.authorisedDepartmentIds])];
    }
    return scope;
}
