import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import {
    departmentsTable,
    employeesTable,
    leaveBalancesTable,
    leaveRequestsTable,
    leaveTypesTable,
    usersTable,
} from "@/drizzle/schemas";
import type { LeaveStatus } from "@/features/leave/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type LeaveTypeRecord = typeof leaveTypesTable.$inferSelect;
export type NewLeaveType = typeof leaveTypesTable.$inferInsert;
export type LeaveBalanceRecord = typeof leaveBalancesTable.$inferSelect;
export type LeaveRequestRecord = typeof leaveRequestsTable.$inferSelect;
export type NewLeaveRequest = typeof leaveRequestsTable.$inferInsert;

const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
const fullNameSql = sql`concat_ws(' ', ${employeesTable.firstName}, ${employeesTable.lastName})`;

// ---------------------------------------------------------------- leave types

export async function listLeaveTypeRows(
    filter: { activeOnly?: boolean } = {},
    executor: Executor = db,
): Promise<LeaveTypeRecord[]> {
    return executor
        .select()
        .from(leaveTypesTable)
        .where(filter.activeOnly ? eq(leaveTypesTable.isActive, true) : undefined)
        .orderBy(asc(leaveTypesTable.name));
}

export async function findLeaveTypeById(typeId: string, executor: Executor = db): Promise<LeaveTypeRecord | null> {
    const [row] = await executor.select().from(leaveTypesTable).where(eq(leaveTypesTable.id, typeId));
    return row ?? null;
}

export async function findLeaveTypeByCode(code: string, executor: Executor = db): Promise<LeaveTypeRecord | null> {
    const [row] = await executor.select().from(leaveTypesTable).where(eq(leaveTypesTable.code, code));
    return row ?? null;
}

export async function insertLeaveType(values: NewLeaveType, executor: Executor = db): Promise<LeaveTypeRecord> {
    const [row] = await executor.insert(leaveTypesTable).values(values).returning();
    if (!row) throw new Error("Failed to create the leave type.");
    return row;
}

export async function updateLeaveTypeRow(
    typeId: string,
    values: Partial<NewLeaveType>,
    executor: Executor = db,
): Promise<LeaveTypeRecord | null> {
    const [row] = await executor.update(leaveTypesTable).set(values).where(eq(leaveTypesTable.id, typeId)).returning();
    return row ?? null;
}

// ---------------------------------------------------------------- balances

/** The balance row for one employee, type and year, created with `defaults` the first time it is needed. */
export async function ensureBalanceRow(
    key: { employeeId: string; leaveTypeId: string; year: number },
    defaults: { allocated: number },
    executor: Executor = db,
): Promise<LeaveBalanceRecord> {
    await executor
        .insert(leaveBalancesTable)
        .values({ ...key, allocated: defaults.allocated })
        .onConflictDoNothing();
    const [row] = await executor
        .select()
        .from(leaveBalancesTable)
        .where(
            and(
                eq(leaveBalancesTable.employeeId, key.employeeId),
                eq(leaveBalancesTable.leaveTypeId, key.leaveTypeId),
                eq(leaveBalancesTable.year, key.year),
            ),
        );
    if (!row) throw new Error("Failed to load the leave balance.");
    return row;
}

/** Creates any missing balance rows in one go. Rows that already exist are left exactly as they are. */
export async function ensureBalanceRows(
    rows: readonly { employeeId: string; leaveTypeId: string; year: number; allocated: number }[],
    executor: Executor = db,
): Promise<void> {
    if (rows.length === 0) return;
    await executor
        .insert(leaveBalancesTable)
        .values([...rows])
        .onConflictDoNothing();
}

/** Sets the days carried into a year, creating the year's row (with its allowance) if it does not exist yet. */
export async function upsertCarriedForward(
    rows: readonly {
        employeeId: string;
        leaveTypeId: string;
        year: number;
        allocated: number;
        carriedForward: number;
    }[],
    executor: Executor = db,
): Promise<void> {
    if (rows.length === 0) return;
    await executor
        .insert(leaveBalancesTable)
        .values([...rows])
        .onConflictDoUpdate({
            target: [leaveBalancesTable.employeeId, leaveBalancesTable.leaveTypeId, leaveBalancesTable.year],
            set: { carriedForward: sql`excluded.carried_forward` },
        });
}

export async function findBalanceRowForUpdate(
    key: { employeeId: string; leaveTypeId: string; year: number },
    executor: Transaction,
): Promise<LeaveBalanceRecord | null> {
    const [row] = await executor
        .select()
        .from(leaveBalancesTable)
        .where(
            and(
                eq(leaveBalancesTable.employeeId, key.employeeId),
                eq(leaveBalancesTable.leaveTypeId, key.leaveTypeId),
                eq(leaveBalancesTable.year, key.year),
            ),
        )
        .for("update");
    return row ?? null;
}

export async function updateBalanceRow(
    balanceId: string,
    values: Partial<Pick<LeaveBalanceRecord, "allocated" | "carriedForward" | "adjustment">>,
    executor: Executor = db,
): Promise<LeaveBalanceRecord | null> {
    const [row] = await executor
        .update(leaveBalancesTable)
        .set(values)
        .where(eq(leaveBalancesTable.id, balanceId))
        .returning();
    return row ?? null;
}

export async function listBalanceRows(
    employeeIds: readonly string[],
    year: number,
    executor: Executor = db,
): Promise<LeaveBalanceRecord[]> {
    if (employeeIds.length === 0) return [];
    return executor
        .select()
        .from(leaveBalancesTable)
        .where(and(inArray(leaveBalancesTable.employeeId, [...employeeIds]), eq(leaveBalancesTable.year, year)));
}

export type LeaveUsageRow = {
    employeeId: string;
    leaveTypeId: string;
    status: LeaveStatus;
    total: number;
};

/** Days approved or still pending, added up per employee, type and status. Requests never span two years. */
export async function sumLeaveDays(
    employeeIds: readonly string[],
    year: number,
    statuses: readonly LeaveStatus[],
    executor: Executor = db,
): Promise<LeaveUsageRow[]> {
    if (employeeIds.length === 0) return [];
    const rows = await executor
        .select({
            employeeId: leaveRequestsTable.employeeId,
            leaveTypeId: leaveRequestsTable.leaveTypeId,
            status: leaveRequestsTable.status,
            total: sql<string>`coalesce(sum(${leaveRequestsTable.days}), 0)`,
        })
        .from(leaveRequestsTable)
        .where(
            and(
                inArray(leaveRequestsTable.employeeId, [...employeeIds]),
                inArray(leaveRequestsTable.status, [...statuses]),
                gte(leaveRequestsTable.startDate, `${year}-01-01`),
                lte(leaveRequestsTable.startDate, `${year}-12-31`),
            ),
        )
        .groupBy(leaveRequestsTable.employeeId, leaveRequestsTable.leaveTypeId, leaveRequestsTable.status);
    return rows.map((row) => ({ ...row, total: Number(row.total) }));
}

// ---------------------------------------------------------------- requests

export async function insertLeaveRequest(
    values: NewLeaveRequest,
    executor: Executor = db,
): Promise<LeaveRequestRecord> {
    const [row] = await executor.insert(leaveRequestsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the leave request.");
    return row;
}

export async function findLeaveRequestById(
    requestId: string,
    executor: Executor = db,
): Promise<LeaveRequestRecord | null> {
    const [row] = await executor.select().from(leaveRequestsTable).where(eq(leaveRequestsTable.id, requestId));
    return row ?? null;
}

export async function findLeaveRequestForUpdate(
    requestId: string,
    executor: Transaction,
): Promise<LeaveRequestRecord | null> {
    const [row] = await executor
        .select()
        .from(leaveRequestsTable)
        .where(eq(leaveRequestsTable.id, requestId))
        .for("update");
    return row ?? null;
}

export async function updateLeaveRequestRow(
    requestId: string,
    values: Partial<NewLeaveRequest>,
    executor: Executor = db,
): Promise<LeaveRequestRecord | null> {
    const [row] = await executor
        .update(leaveRequestsTable)
        .set(values)
        .where(eq(leaveRequestsTable.id, requestId))
        .returning();
    return row ?? null;
}

/** Requests (pending or approved) that touch any day between `start` and `end`. */
export async function findOpenRequestsInRange(
    employeeId: string,
    start: string,
    end: string,
    executor: Executor = db,
): Promise<LeaveRequestRecord[]> {
    return executor
        .select()
        .from(leaveRequestsTable)
        .where(
            and(
                eq(leaveRequestsTable.employeeId, employeeId),
                inArray(leaveRequestsTable.status, ["PENDING", "APPROVED"]),
                lte(leaveRequestsTable.startDate, end),
                gte(leaveRequestsTable.endDate, start),
            ),
        );
}

export type LeaveRequestRow = {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    departmentName: string | null;
    leaveTypeId: string;
    leaveTypeCode: string;
    leaveTypeName: string;
    isPaid: boolean;
    startDate: string;
    endDate: string;
    dayPart: LeaveRequestRecord["dayPart"];
    days: number;
    reason: string;
    status: LeaveStatus;
    recordedByHr: boolean;
    decisionNote: string | null;
    decidedAt: Date | null;
    decidedByName: string | null;
    createdAt: Date;
    /** For the access checks that happen after the query. */
    managerId: string | null;
    teamLeadId: string | null;
    departmentId: string | null;
};

const requestColumns = {
    id: leaveRequestsTable.id,
    employeeId: leaveRequestsTable.employeeId,
    employeeCode: employeesTable.employeeCode,
    firstName: employeesTable.firstName,
    lastName: employeesTable.lastName,
    departmentName: departmentsTable.name,
    leaveTypeId: leaveRequestsTable.leaveTypeId,
    leaveTypeCode: leaveTypesTable.code,
    leaveTypeName: leaveTypesTable.name,
    isPaid: leaveTypesTable.isPaid,
    startDate: leaveRequestsTable.startDate,
    endDate: leaveRequestsTable.endDate,
    dayPart: leaveRequestsTable.dayPart,
    days: leaveRequestsTable.days,
    reason: leaveRequestsTable.reason,
    status: leaveRequestsTable.status,
    recordedByHr: leaveRequestsTable.recordedByHr,
    decisionNote: leaveRequestsTable.decisionNote,
    decidedAt: leaveRequestsTable.decidedAt,
    decidedByName: usersTable.name,
    createdAt: leaveRequestsTable.createdAt,
    managerId: employeesTable.managerId,
    teamLeadId: employeesTable.teamLeadId,
    departmentId: employeesTable.departmentId,
};

function toRequestRow({
    firstName,
    lastName,
    ...row
}: {
    firstName: string;
    lastName: string | null;
} & Omit<LeaveRequestRow, "employeeName">): LeaveRequestRow {
    return { ...row, employeeName: [firstName, lastName].filter(Boolean).join(" ") };
}

/** Everything needed to show a request, with its employee, type and decider. */
function requestQuery(executor: Executor) {
    return executor
        .select(requestColumns)
        .from(leaveRequestsTable)
        .innerJoin(employeesTable, eq(employeesTable.id, leaveRequestsTable.employeeId))
        .innerJoin(leaveTypesTable, eq(leaveTypesTable.id, leaveRequestsTable.leaveTypeId))
        .leftJoin(departmentsTable, eq(departmentsTable.id, employeesTable.departmentId))
        .leftJoin(usersTable, eq(usersTable.id, leaveRequestsTable.decidedByUserId));
}

export async function listLeaveRequestRows(filter: {
    offset: number;
    limit: number;
    employeeId?: string;
    /** Limits the people whose requests are listed (the caller's approval scope). */
    scopeCondition?: SQL;
    excludeEmployeeId?: string | null;
    status?: LeaveStatus;
    search?: string;
}): Promise<{ items: LeaveRequestRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
        filter.employeeId ? eq(leaveRequestsTable.employeeId, filter.employeeId) : undefined,
        filter.scopeCondition,
        filter.excludeEmployeeId ? ne(leaveRequestsTable.employeeId, filter.excludeEmployeeId) : undefined,
        filter.status ? eq(leaveRequestsTable.status, filter.status) : undefined,
    ];
    if (filter.search) {
        const pattern = likePattern(filter.search);
        conditions.push(or(sql`${fullNameSql} ilike ${pattern}`, sql`${employeesTable.employeeCode} ilike ${pattern}`));
    }
    const where = and(...conditions);

    const [items, [totalRow]] = await Promise.all([
        requestQuery(db)
            .where(where)
            // Waiting requests first, oldest first so nothing is forgotten; then the newest leave.
            .orderBy(
                sql`(${leaveRequestsTable.status} = 'PENDING') desc`,
                sql`case when ${leaveRequestsTable.status} = 'PENDING' then ${leaveRequestsTable.createdAt} end asc`,
                desc(leaveRequestsTable.startDate),
                desc(leaveRequestsTable.createdAt),
            )
            .limit(filter.limit)
            .offset(filter.offset),
        db
            .select({ total: count() })
            .from(leaveRequestsTable)
            .innerJoin(employeesTable, eq(employeesTable.id, leaveRequestsTable.employeeId))
            .where(where),
    ]);
    return { items: items.map(toRequestRow), total: totalRow?.total ?? 0 };
}

export async function getLeaveRequestRow(requestId: string, executor: Executor = db): Promise<LeaveRequestRow | null> {
    const [row] = await requestQuery(executor).where(eq(leaveRequestsTable.id, requestId));
    return row ? toRequestRow(row) : null;
}

/** Requests that touch the range, for calendars and the attendance view. */
export async function listLeaveRequestsInRange(filter: {
    from: string;
    to: string;
    statuses: readonly LeaveStatus[];
    employeeIds?: readonly string[];
    /** Restricts to people the caller may see (a scope, a department, or the caller themselves). */
    visibleCondition?: SQL;
}): Promise<LeaveRequestRow[]> {
    if (filter.employeeIds && filter.employeeIds.length === 0) return [];
    const rows = await requestQuery(db)
        .where(
            and(
                inArray(leaveRequestsTable.status, [...filter.statuses]),
                lte(leaveRequestsTable.startDate, filter.to),
                gte(leaveRequestsTable.endDate, filter.from),
                filter.employeeIds ? inArray(leaveRequestsTable.employeeId, [...filter.employeeIds]) : undefined,
                filter.visibleCondition,
            ),
        )
        .orderBy(asc(leaveRequestsTable.startDate), asc(employeesTable.firstName));
    return rows.map(toRequestRow);
}

export async function countPendingLeaveRequests(filter: {
    scopeCondition: SQL;
    excludeEmployeeId: string | null;
}): Promise<number> {
    const [row] = await db
        .select({ total: count() })
        .from(leaveRequestsTable)
        .innerJoin(employeesTable, eq(employeesTable.id, leaveRequestsTable.employeeId))
        .where(
            and(
                eq(leaveRequestsTable.status, "PENDING"),
                filter.scopeCondition,
                filter.excludeEmployeeId ? ne(leaveRequestsTable.employeeId, filter.excludeEmployeeId) : undefined,
            ),
        );
    return row?.total ?? 0;
}

export async function summariseLeaveRequests(filter: {
    scopeCondition: SQL;
    from?: string;
    to?: string;
    year?: number;
}): Promise<{
    byStatus: { status: LeaveStatus; count: number; days: number }[];
    byType: { leaveTypeId: string; leaveTypeCode: string; leaveTypeName: string; count: number; days: number }[];
}> {
    const rangeConditions: (SQL | undefined)[] = [filter.scopeCondition];
    if (filter.from && filter.to) {
        rangeConditions.push(
            lte(leaveRequestsTable.startDate, filter.to),
            gte(leaveRequestsTable.endDate, filter.from),
        );
    } else if (filter.year !== undefined) {
        rangeConditions.push(
            gte(leaveRequestsTable.startDate, `${filter.year}-01-01`),
            lte(leaveRequestsTable.startDate, `${filter.year}-12-31`),
        );
    }
    const where = and(...rangeConditions);

    const [byStatus, byType] = await Promise.all([
        db
            .select({
                status: leaveRequestsTable.status,
                total: count(),
                days: sql<number>`coalesce(sum(${leaveRequestsTable.days}), 0)::float`,
            })
            .from(leaveRequestsTable)
            .innerJoin(employeesTable, eq(employeesTable.id, leaveRequestsTable.employeeId))
            .where(where)
            .groupBy(leaveRequestsTable.status),
        db
            .select({
                leaveTypeId: leaveTypesTable.id,
                leaveTypeCode: leaveTypesTable.code,
                leaveTypeName: leaveTypesTable.name,
                total: count(),
                days: sql<number>`coalesce(sum(${leaveRequestsTable.days}), 0)::float`,
            })
            .from(leaveRequestsTable)
            .innerJoin(employeesTable, eq(employeesTable.id, leaveRequestsTable.employeeId))
            .innerJoin(leaveTypesTable, eq(leaveTypesTable.id, leaveRequestsTable.leaveTypeId))
            .where(where)
            .groupBy(leaveTypesTable.id, leaveTypesTable.code, leaveTypesTable.name)
            .orderBy(asc(leaveTypesTable.name)),
    ]);

    return {
        byStatus: byStatus.map((row) => ({
            status: row.status,
            count: Number(row.total),
            days: Number(row.days),
        })),
        byType: byType.map((row) => ({
            leaveTypeId: row.leaveTypeId,
            leaveTypeCode: row.leaveTypeCode,
            leaveTypeName: row.leaveTypeName,
            count: Number(row.total),
            days: Number(row.days),
        })),
    };
}

// ---------------------------------------------------------------- people

export type LeaveEmployee = {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string | null;
    departmentName: string | null;
    dateOfJoining: string;
    exitDate: string | null;
    gender: (typeof employeesTable.$inferSelect)["gender"];
};

const leaveEmployeeColumns = {
    id: employeesTable.id,
    employeeCode: employeesTable.employeeCode,
    firstName: employeesTable.firstName,
    lastName: employeesTable.lastName,
    departmentName: departmentsTable.name,
    dateOfJoining: employeesTable.dateOfJoining,
    exitDate: employeesTable.exitDate,
    gender: employeesTable.gender,
};

/** Employees (within `scopeCondition`) who were employed at some point during `year`. */
export async function listLeaveEmployees(filter: {
    scopeCondition: SQL;
    year: number;
    search?: string;
    departmentId?: string;
    offset: number;
    limit: number;
}): Promise<{ items: LeaveEmployee[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
        filter.scopeCondition,
        lte(employeesTable.dateOfJoining, `${filter.year}-12-31`),
        or(isNull(employeesTable.exitDate), gte(employeesTable.exitDate, `${filter.year}-01-01`)),
        filter.departmentId ? eq(employeesTable.departmentId, filter.departmentId) : undefined,
    ];
    if (filter.search) {
        const pattern = likePattern(filter.search);
        conditions.push(or(sql`${fullNameSql} ilike ${pattern}`, sql`${employeesTable.employeeCode} ilike ${pattern}`));
    }
    const where = and(...conditions);

    const [items, [totalRow]] = await Promise.all([
        db
            .select(leaveEmployeeColumns)
            .from(employeesTable)
            .leftJoin(departmentsTable, eq(departmentsTable.id, employeesTable.departmentId))
            .where(where)
            .orderBy(asc(employeesTable.firstName), asc(employeesTable.lastName), asc(employeesTable.employeeCode))
            .limit(filter.limit)
            .offset(filter.offset),
        db.select({ total: count() }).from(employeesTable).where(where),
    ]);
    return { items, total: totalRow?.total ?? 0 };
}

/** Everyone still employed when `year` ends, for the year-end carry forward. */
export async function listEmployeesForCarryForward(year: number, executor: Executor = db): Promise<LeaveEmployee[]> {
    return executor
        .select(leaveEmployeeColumns)
        .from(employeesTable)
        .leftJoin(departmentsTable, eq(departmentsTable.id, employeesTable.departmentId))
        .where(
            and(
                lte(employeesTable.dateOfJoining, `${year}-12-31`),
                ne(employeesTable.status, "EXITED"),
                or(isNull(employeesTable.exitDate), gte(employeesTable.exitDate, `${year + 1}-01-01`)),
            ),
        )
        .orderBy(asc(employeesTable.employeeCode));
}
