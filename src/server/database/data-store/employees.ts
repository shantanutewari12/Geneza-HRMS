import "server-only";
import { and, asc, count, eq, gte, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { departmentsTable, designationsTable, employeesTable, usersTable } from "@/drizzle/schemas";
import { formatEmployeeCode, type EmployeeStatus } from "@/features/employees/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type NewEmployee = typeof employeesTable.$inferInsert;
export type EmployeeRecord = typeof employeesTable.$inferSelect;

/** Escapes LIKE wildcards so user input is matched literally. */
const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

const fullNameSql = sql`concat_ws(' ', ${employeesTable.firstName}, ${employeesTable.lastName})`;

export async function nextEmployeeCode(executor: Executor = db): Promise<string> {
    const result = await executor.execute<{ value: string }>(sql`select nextval('employee_code_seq')::text as value`);
    const row = Array.isArray(result) ? result[0] : (result as { rows: { value: string }[] }).rows[0];
    return formatEmployeeCode(Number(row?.value));
}

export async function insertEmployee(values: NewEmployee, executor: Executor = db): Promise<EmployeeRecord> {
    const [row] = await executor.insert(employeesTable).values(values).returning();
    if (!row) throw new Error("Failed to create the employee.");
    return row;
}

export async function updateEmployeeRow(
    employeeId: string,
    values: Partial<NewEmployee>,
    executor: Executor = db,
): Promise<EmployeeRecord | null> {
    const [row] = await executor
        .update(employeesTable)
        .set(values)
        .where(eq(employeesTable.id, employeeId))
        .returning();
    return row ?? null;
}

export async function findEmployeeById(employeeId: string, executor: Executor = db): Promise<EmployeeRecord | null> {
    const [row] = await executor.select().from(employeesTable).where(eq(employeesTable.id, employeeId));
    return row ?? null;
}

/** Row lock for read-modify-write updates (status changes, hierarchy edits). */
export async function findEmployeeByIdForUpdate(
    employeeId: string,
    executor: Transaction,
): Promise<EmployeeRecord | null> {
    const [row] = await executor.select().from(employeesTable).where(eq(employeesTable.id, employeeId)).for("update");
    return row ?? null;
}

export async function findEmployeeByWorkEmail(workEmail: string, executor: Executor = db) {
    const [row] = await executor
        .select({ id: employeesTable.id })
        .from(employeesTable)
        .where(eq(employeesTable.workEmail, workEmail));
    return row ?? null;
}

/** Who this user is in the organisation: their employee record and the departments they head. */
export async function findActorEmployeeContext(userId: string, executor: Executor = db) {
    const [employee] = await executor
        .select({ id: employeesTable.id, status: employeesTable.status })
        .from(employeesTable)
        .where(eq(employeesTable.userId, userId));
    if (!employee) return { employeeId: null, headedDepartmentIds: [] as string[] };

    const headed = await executor
        .select({ id: departmentsTable.id })
        .from(departmentsTable)
        .where(and(eq(departmentsTable.headEmployeeId, employee.id), eq(departmentsTable.isActive, true)));
    return { employeeId: employee.id, headedDepartmentIds: headed.map((row) => row.id) };
}

export type EmployeeDetail = EmployeeRecord & {
    departmentName: string | null;
    designationName: string | null;
    managerName: string | null;
    teamLeadName: string | null;
    buddyName: string | null;
    hasLogin: boolean;
    loginActive: boolean | null;
};

const displayName = (first: string | null, last: string | null) =>
    first ? [first, last].filter(Boolean).join(" ") : null;

export async function getEmployeeDetail(employeeId: string, executor: Executor = db): Promise<EmployeeDetail | null> {
    const manager = alias(employeesTable, "manager");
    const teamLead = alias(employeesTable, "team_lead");
    const buddy = alias(employeesTable, "buddy");

    const [row] = await executor
        .select({
            employee: employeesTable,
            departmentName: departmentsTable.name,
            designationName: designationsTable.name,
            managerFirst: manager.firstName,
            managerLast: manager.lastName,
            teamLeadFirst: teamLead.firstName,
            teamLeadLast: teamLead.lastName,
            buddyFirst: buddy.firstName,
            buddyLast: buddy.lastName,
            loginActive: usersTable.isActive,
        })
        .from(employeesTable)
        .leftJoin(departmentsTable, eq(departmentsTable.id, employeesTable.departmentId))
        .leftJoin(designationsTable, eq(designationsTable.id, employeesTable.designationId))
        .leftJoin(manager, eq(manager.id, employeesTable.managerId))
        .leftJoin(teamLead, eq(teamLead.id, employeesTable.teamLeadId))
        .leftJoin(buddy, eq(buddy.id, employeesTable.buddyId))
        .leftJoin(usersTable, eq(usersTable.id, employeesTable.userId))
        .where(eq(employeesTable.id, employeeId));
    if (!row) return null;

    return {
        ...row.employee,
        departmentName: row.departmentName,
        designationName: row.designationName,
        managerName: displayName(row.managerFirst, row.managerLast),
        teamLeadName: displayName(row.teamLeadFirst, row.teamLeadLast),
        buddyName: displayName(row.buddyFirst, row.buddyLast),
        hasLogin: row.employee.userId !== null,
        loginActive: row.loginActive,
    };
}

/** Public, non-sensitive columns only: safe to show to every signed-in employee. */
export type DirectoryRow = {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string | null;
    workEmail: string;
    status: EmployeeStatus;
    workLocation: string | null;
    dateOfJoining: string;
    departmentId: string | null;
    departmentName: string | null;
    designationName: string | null;
    managerId: string | null;
    teamLeadId: string | null;
    managerName: string | null;
};

type DirectoryFilter = {
    offset: number;
    limit: number;
    search?: string;
    departmentId?: string;
    status?: EmployeeStatus;
    /** Hide exited employees (everyone except HR). */
    excludeExited: boolean;
    /** Restrict to this predicate (an `employeeScopeCondition`), e.g. "people I manage". */
    scopeCondition?: SQL;
};

export async function listDirectory(filter: DirectoryFilter): Promise<{ items: DirectoryRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
        filter.excludeExited ? ne(employeesTable.status, "EXITED") : undefined,
        filter.departmentId ? eq(employeesTable.departmentId, filter.departmentId) : undefined,
        filter.status ? eq(employeesTable.status, filter.status) : undefined,
        filter.scopeCondition,
    ];
    if (filter.search) {
        const pattern = likePattern(filter.search);
        conditions.push(
            or(
                sql`${fullNameSql} ilike ${pattern}`,
                sql`${employeesTable.employeeCode} ilike ${pattern}`,
                sql`${employeesTable.workEmail} ilike ${pattern}`,
            ),
        );
    }
    const where = and(...conditions);
    const manager = alias(employeesTable, "manager");

    const [items, [totalRow]] = await Promise.all([
        db
            .select({
                id: employeesTable.id,
                employeeCode: employeesTable.employeeCode,
                firstName: employeesTable.firstName,
                lastName: employeesTable.lastName,
                workEmail: employeesTable.workEmail,
                status: employeesTable.status,
                workLocation: employeesTable.workLocation,
                dateOfJoining: employeesTable.dateOfJoining,
                departmentId: employeesTable.departmentId,
                departmentName: departmentsTable.name,
                designationName: designationsTable.name,
                managerId: employeesTable.managerId,
                teamLeadId: employeesTable.teamLeadId,
                managerFirst: manager.firstName,
                managerLast: manager.lastName,
            })
            .from(employeesTable)
            .leftJoin(departmentsTable, eq(departmentsTable.id, employeesTable.departmentId))
            .leftJoin(designationsTable, eq(designationsTable.id, employeesTable.designationId))
            .leftJoin(manager, eq(manager.id, employeesTable.managerId))
            .where(where)
            .orderBy(asc(employeesTable.firstName), asc(employeesTable.lastName), asc(employeesTable.employeeCode))
            .limit(filter.limit)
            .offset(filter.offset),
        db.select({ total: count() }).from(employeesTable).where(where),
    ]);

    return {
        items: items.map(({ managerFirst, managerLast, ...row }) => ({
            ...row,
            managerName: displayName(managerFirst, managerLast),
        })),
        total: totalRow?.total ?? 0,
    };
}

export type OrgChartNode = {
    id: string;
    employeeCode: string;
    name: string;
    designationName: string | null;
    departmentName: string | null;
    managerId: string | null;
    status: EmployeeStatus;
};

/** Everyone except exited employees, flat. The tree is assembled in `buildOrgTree`. */
export async function listOrgChartNodes(): Promise<OrgChartNode[]> {
    const rows = await db
        .select({
            id: employeesTable.id,
            employeeCode: employeesTable.employeeCode,
            firstName: employeesTable.firstName,
            lastName: employeesTable.lastName,
            designationName: designationsTable.name,
            departmentName: departmentsTable.name,
            managerId: employeesTable.managerId,
            status: employeesTable.status,
        })
        .from(employeesTable)
        .leftJoin(departmentsTable, eq(departmentsTable.id, employeesTable.departmentId))
        .leftJoin(designationsTable, eq(designationsTable.id, employeesTable.designationId))
        .where(ne(employeesTable.status, "EXITED"))
        .orderBy(asc(employeesTable.firstName), asc(employeesTable.lastName));
    return rows.map(({ firstName, lastName, ...row }) => ({ ...row, name: displayName(firstName, lastName) ?? "" }));
}

export type EmployeeOption = { id: string; employeeCode: string; name: string; designationName: string | null };

/** Compact list for "reports to", "team lead", "buddy" and "department head" pickers. */
export async function listEmployeeOptions(): Promise<EmployeeOption[]> {
    const rows = await db
        .select({
            id: employeesTable.id,
            employeeCode: employeesTable.employeeCode,
            firstName: employeesTable.firstName,
            lastName: employeesTable.lastName,
            designationName: designationsTable.name,
        })
        .from(employeesTable)
        .leftJoin(designationsTable, eq(designationsTable.id, employeesTable.designationId))
        .where(ne(employeesTable.status, "EXITED"))
        .orderBy(asc(employeesTable.firstName), asc(employeesTable.lastName))
        .limit(1000);
    return rows.map(({ firstName, lastName, ...row }) => ({ ...row, name: displayName(firstName, lastName) ?? "" }));
}

/**
 * Walks up the reporting line from `startId` and returns the ids visited (nearest manager first).
 * Stops at a cycle or after `maxDepth` hops so corrupt data can never hang a request.
 */
export async function getManagerChain(startId: string, executor: Executor = db, maxDepth = 50): Promise<string[]> {
    const chain: string[] = [];
    let current: string | null = startId;
    while (current && chain.length < maxDepth) {
        const [row]: { managerId: string | null }[] = await executor
            .select({ managerId: employeesTable.managerId })
            .from(employeesTable)
            .where(eq(employeesTable.id, current));
        current = row?.managerId ?? null;
        if (!current || chain.includes(current)) break;
        chain.push(current);
    }
    return chain;
}

export async function countDirectReports(managerId: string, executor: Executor = db) {
    const [row] = await executor
        .select({ total: count() })
        .from(employeesTable)
        .where(and(eq(employeesTable.managerId, managerId), ne(employeesTable.status, "EXITED")));
    return row?.total ?? 0;
}

export async function countEmployeesMatching(filter: {
    scopeCondition?: SQL;
    status?: EmployeeStatus;
    statuses?: readonly EmployeeStatus[];
    joinedOnOrAfter?: string;
    excludeExited?: boolean;
    excludeEmployeeId?: string | null;
}): Promise<number> {
    const conditions: (SQL | undefined)[] = [
        filter.scopeCondition,
        filter.status ? eq(employeesTable.status, filter.status) : undefined,
        filter.statuses && filter.statuses.length > 0
            ? inArray(employeesTable.status, [...filter.statuses])
            : undefined,
        filter.joinedOnOrAfter ? gte(employeesTable.dateOfJoining, filter.joinedOnOrAfter) : undefined,
        filter.excludeExited ? ne(employeesTable.status, "EXITED") : undefined,
        filter.excludeEmployeeId ? ne(employeesTable.id, filter.excludeEmployeeId) : undefined,
    ];
    const [row] = await db
        .select({ total: count() })
        .from(employeesTable)
        .where(and(...conditions));
    return Number(row?.total ?? 0);
}

export async function countEmployeesByDepartment(filter: {
    scopeCondition?: SQL;
    excludeExited?: boolean;
}): Promise<{ departmentId: string | null; departmentName: string; count: number }[]> {
    const conditions: (SQL | undefined)[] = [
        filter.scopeCondition,
        filter.excludeExited ? ne(employeesTable.status, "EXITED") : undefined,
    ];
    const rows = await db
        .select({
            departmentId: employeesTable.departmentId,
            departmentName: departmentsTable.name,
            total: count(),
        })
        .from(employeesTable)
        .leftJoin(departmentsTable, eq(departmentsTable.id, employeesTable.departmentId))
        .where(and(...conditions))
        .groupBy(employeesTable.departmentId, departmentsTable.name)
        .orderBy(asc(departmentsTable.name));
    return rows.map((row) => ({
        departmentId: row.departmentId,
        departmentName: row.departmentName ?? "Unassigned",
        count: Number(row.total),
    }));
}

export async function countEmployeesByStatus(filter: {
    scopeCondition?: SQL;
}): Promise<{ status: EmployeeStatus; count: number }[]> {
    const rows = await db
        .select({
            status: employeesTable.status,
            total: count(),
        })
        .from(employeesTable)
        .where(filter.scopeCondition)
        .groupBy(employeesTable.status);
    return rows.map((row) => ({ status: row.status, count: Number(row.total) }));
}

export async function countIncompleteOnboardingEmployees(): Promise<number> {
    const [row] = await db
        .select({ total: count() })
        .from(employeesTable)
        .where(eq(employeesTable.status, "ONBOARDING"));
    return Number(row?.total ?? 0);
}

export async function findEmployeesByIds(ids: readonly string[], executor: Executor = db) {
    if (ids.length === 0) return [];
    return executor
        .select({ id: employeesTable.id, status: employeesTable.status, userId: employeesTable.userId })
        .from(employeesTable)
        .where(inArray(employeesTable.id, [...ids]));
}
