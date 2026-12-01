import "server-only";
import { and, asc, count, eq, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { departmentsTable, designationsTable, employeesTable } from "@/drizzle/schemas";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type DepartmentRow = {
    id: string;
    name: string;
    code: string;
    description: string | null;
    isActive: boolean;
    headEmployeeId: string | null;
    headName: string | null;
    employeeCount: number;
};

/** Departments with their head and headcount (exited employees are not counted). */
export async function listDepartments(executor: Executor = db): Promise<DepartmentRow[]> {
    const head = alias(employeesTable, "head");
    const rows = await executor
        .select({
            id: departmentsTable.id,
            name: departmentsTable.name,
            code: departmentsTable.code,
            description: departmentsTable.description,
            isActive: departmentsTable.isActive,
            headEmployeeId: departmentsTable.headEmployeeId,
            headFirstName: head.firstName,
            headLastName: head.lastName,
            employeeCount: sql<number>`(
                select count(*)::int from ${employeesTable}
                where ${employeesTable.departmentId} = ${departmentsTable.id} and ${employeesTable.status} <> 'EXITED'
            )`,
        })
        .from(departmentsTable)
        .leftJoin(head, eq(head.id, departmentsTable.headEmployeeId))
        .orderBy(asc(departmentsTable.name));

    return rows.map(({ headFirstName, headLastName, ...row }) => ({
        ...row,
        headName: headFirstName ? [headFirstName, headLastName].filter(Boolean).join(" ") : null,
    }));
}

export async function findDepartmentById(departmentId: string, executor: Executor = db) {
    const [row] = await executor.select().from(departmentsTable).where(eq(departmentsTable.id, departmentId));
    return row ?? null;
}

/** Case-insensitive name or exact code clash, optionally ignoring the department being edited. */
export async function findDepartmentClash(
    name: string,
    code: string,
    excludeId: string | null,
    executor: Executor = db,
) {
    const clash = sql`(lower(${departmentsTable.name}) = lower(${name}) or ${departmentsTable.code} = ${code})`;
    const [row] = await executor
        .select({ id: departmentsTable.id, name: departmentsTable.name, code: departmentsTable.code })
        .from(departmentsTable)
        .where(excludeId ? and(clash, ne(departmentsTable.id, excludeId)) : clash)
        .limit(1);
    return row ?? null;
}

export async function insertDepartment(values: typeof departmentsTable.$inferInsert, executor: Executor = db) {
    const [row] = await executor.insert(departmentsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the department.");
    return row;
}

export async function updateDepartmentRow(
    departmentId: string,
    values: Partial<typeof departmentsTable.$inferInsert>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(departmentsTable)
        .set(values)
        .where(eq(departmentsTable.id, departmentId))
        .returning();
    return row ?? null;
}

export async function countActiveEmployeesInDepartment(departmentId: string, executor: Executor = db) {
    const [row] = await executor
        .select({ total: count() })
        .from(employeesTable)
        .where(and(eq(employeesTable.departmentId, departmentId), ne(employeesTable.status, "EXITED")));
    return row?.total ?? 0;
}

export type DesignationRow = { id: string; name: string; isActive: boolean; employeeCount: number };

export async function listDesignations(executor: Executor = db): Promise<DesignationRow[]> {
    // A join (rather than a correlated subquery) keeps every column table-qualified.
    return executor
        .select({
            id: designationsTable.id,
            name: designationsTable.name,
            isActive: designationsTable.isActive,
            employeeCount: sql<number>`(count(${employeesTable.id}) filter (where ${employeesTable.status} <> 'EXITED'))::int`,
        })
        .from(designationsTable)
        .leftJoin(employeesTable, eq(employeesTable.designationId, designationsTable.id))
        .groupBy(designationsTable.id)
        .orderBy(asc(designationsTable.name));
}
export async function findDesignationById(designationId: string, executor: Executor = db) {
    const [row] = await executor.select().from(designationsTable).where(eq(designationsTable.id, designationId));
    return row ?? null;
}

export async function findDesignationByName(name: string, excludeId: string | null, executor: Executor = db) {
    const match = sql`lower(${designationsTable.name}) = lower(${name})`;
    const [row] = await executor
        .select({ id: designationsTable.id })
        .from(designationsTable)
        .where(excludeId ? and(match, ne(designationsTable.id, excludeId)) : match)
        .limit(1);
    return row ?? null;
}

export async function insertDesignation(values: typeof designationsTable.$inferInsert, executor: Executor = db) {
    const [row] = await executor.insert(designationsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the designation.");
    return row;
}

export async function updateDesignationRow(
    designationId: string,
    values: Partial<typeof designationsTable.$inferInsert>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(designationsTable)
        .set(values)
        .where(eq(designationsTable.id, designationId))
        .returning();
    return row ?? null;
}
