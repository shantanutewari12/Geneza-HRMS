import { eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { employeesTable } from "@/drizzle/schemas";
import type { EmployeeScope } from "@/server/access-control/employee-scope";

/**
 * Translates a resolved `EmployeeScope` into a SQL predicate on `employees`.
 * It mirrors `canAccessEmployee` exactly (an empty scope matches nobody), so list queries and single-record checks
 * can never disagree about who a user may see.
 */
export function employeeScopeCondition(scope: EmployeeScope): SQL {
    if (scope.all) return sql`true`;

    const conditions: SQL[] = [];
    if (scope.selfEmployeeId) conditions.push(eq(employeesTable.id, scope.selfEmployeeId));
    if (scope.managedBy) conditions.push(eq(employeesTable.managerId, scope.managedBy));
    if (scope.ledBy) conditions.push(eq(employeesTable.teamLeadId, scope.ledBy));
    if (scope.departmentIds.length > 0) conditions.push(inArray(employeesTable.departmentId, scope.departmentIds));

    return or(...conditions) ?? sql`false`;
}
