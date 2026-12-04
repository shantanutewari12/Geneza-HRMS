import "server-only";
import { and, asc, count, desc, eq, gte, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import {
    employeesTable,
    timesheetEntriesTable,
    timesheetGroupsTable,
    timesheetPeriodsTable,
    timesheetsTable,
} from "@/drizzle/schemas";
import type { TimesheetPeriodStatus, TimesheetStatus } from "@/features/timesheets/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
const fullNameSql = sql`concat_ws(' ', ${employeesTable.firstName}, ${employeesTable.lastName})`;

type Executor = Database | Transaction;

export type TimesheetPeriodRecord = typeof timesheetPeriodsTable.$inferSelect;
export type NewTimesheetPeriod = typeof timesheetPeriodsTable.$inferInsert;
export type TimesheetGroupRecord = typeof timesheetGroupsTable.$inferSelect;
export type NewTimesheetGroup = typeof timesheetGroupsTable.$inferInsert;
export type TimesheetRecord = typeof timesheetsTable.$inferSelect;
export type NewTimesheet = typeof timesheetsTable.$inferInsert;
export type TimesheetEntryRecord = typeof timesheetEntriesTable.$inferSelect;
export type NewTimesheetEntry = typeof timesheetEntriesTable.$inferInsert;

// ---------------------------------------------------------------- periods

export async function insertPeriod(values: NewTimesheetPeriod, executor: Executor = db) {
    const [row] = await executor.insert(timesheetPeriodsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the timesheet period.");
    return row;
}

export async function findPeriodById(periodId: string, executor: Executor = db): Promise<TimesheetPeriodRecord | null> {
    const [row] = await executor.select().from(timesheetPeriodsTable).where(eq(timesheetPeriodsTable.id, periodId));
    return row ?? null;
}

export async function findPeriodByIdForUpdate(
    periodId: string,
    executor: Executor,
): Promise<TimesheetPeriodRecord | null> {
    const [row] = await executor
        .select()
        .from(timesheetPeriodsTable)
        .where(eq(timesheetPeriodsTable.id, periodId))
        .for("update");
    return row ?? null;
}

export async function findPeriodByDates(
    startDate: string,
    endDate: string,
    executor: Executor = db,
): Promise<TimesheetPeriodRecord | null> {
    const [row] = await executor
        .select()
        .from(timesheetPeriodsTable)
        .where(and(eq(timesheetPeriodsTable.startDate, startDate), eq(timesheetPeriodsTable.endDate, endDate)));
    return row ?? null;
}

export async function updatePeriodRow(
    periodId: string,
    values: Partial<Pick<TimesheetPeriodRecord, "label" | "status">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(timesheetPeriodsTable)
        .set(values)
        .where(eq(timesheetPeriodsTable.id, periodId))
        .returning();
    return row ?? null;
}

export async function listPeriodRows(
    filter: { status?: TimesheetPeriodStatus; offset?: number; limit?: number } = {},
    executor: Executor = db,
) {
    const conditions: SQL[] = [];
    if (filter.status) conditions.push(eq(timesheetPeriodsTable.status, filter.status));
    const where = conditions.length ? and(...conditions) : undefined;

    const [countRow] = await executor.select({ total: count() }).from(timesheetPeriodsTable).where(where);
    const total = Number(countRow?.total ?? 0);

    let query = executor
        .select()
        .from(timesheetPeriodsTable)
        .where(where)
        .orderBy(desc(timesheetPeriodsTable.startDate), desc(timesheetPeriodsTable.endDate))
        .$dynamic();
    if (filter.offset !== undefined) query = query.offset(filter.offset);
    if (filter.limit !== undefined) query = query.limit(filter.limit);

    return { items: await query, total };
}

export async function listOpenPeriods(executor: Executor = db) {
    return executor
        .select()
        .from(timesheetPeriodsTable)
        .where(eq(timesheetPeriodsTable.status, "OPEN"))
        .orderBy(desc(timesheetPeriodsTable.startDate), desc(timesheetPeriodsTable.endDate));
}

// ---------------------------------------------------------------- groups

export async function insertGroup(values: NewTimesheetGroup, executor: Executor = db) {
    const [row] = await executor.insert(timesheetGroupsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the timesheet group.");
    return row;
}

export async function findGroupById(groupId: string, executor: Executor = db): Promise<TimesheetGroupRecord | null> {
    const [row] = await executor.select().from(timesheetGroupsTable).where(eq(timesheetGroupsTable.id, groupId));
    return row ?? null;
}

export async function updateGroupRow(
    groupId: string,
    values: Partial<Pick<TimesheetGroupRecord, "name" | "isActive">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(timesheetGroupsTable)
        .set(values)
        .where(eq(timesheetGroupsTable.id, groupId))
        .returning();
    return row ?? null;
}

export async function listGroupRows({ activeOnly = false }: { activeOnly?: boolean } = {}, executor: Executor = db) {
    const where = activeOnly ? eq(timesheetGroupsTable.isActive, true) : undefined;
    return executor.select().from(timesheetGroupsTable).where(where).orderBy(asc(timesheetGroupsTable.name));
}

// ---------------------------------------------------------------- timesheets

export async function insertTimesheet(values: NewTimesheet, executor: Executor = db) {
    const [row] = await executor.insert(timesheetsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the timesheet.");
    return row;
}

export async function findTimesheetById(timesheetId: string, executor: Executor = db): Promise<TimesheetRecord | null> {
    const [row] = await executor.select().from(timesheetsTable).where(eq(timesheetsTable.id, timesheetId));
    return row ?? null;
}

export async function findTimesheetForUpdate(timesheetId: string, executor: Executor): Promise<TimesheetRecord | null> {
    const [row] = await executor
        .select()
        .from(timesheetsTable)
        .where(eq(timesheetsTable.id, timesheetId))
        .for("update");
    return row ?? null;
}

export async function findTimesheetByEmployeePeriod(
    employeeId: string,
    periodId: string,
    executor: Executor = db,
): Promise<TimesheetRecord | null> {
    const [row] = await executor
        .select()
        .from(timesheetsTable)
        .where(and(eq(timesheetsTable.employeeId, employeeId), eq(timesheetsTable.periodId, periodId)));
    return row ?? null;
}

export async function findTimesheetByEmployeePeriodForUpdate(
    employeeId: string,
    periodId: string,
    executor: Executor,
): Promise<TimesheetRecord | null> {
    const [row] = await executor
        .select()
        .from(timesheetsTable)
        .where(and(eq(timesheetsTable.employeeId, employeeId), eq(timesheetsTable.periodId, periodId)))
        .for("update");
    return row ?? null;
}

export async function updateTimesheetRow(
    timesheetId: string,
    values: Partial<Pick<TimesheetRecord, "status" | "submittedAt" | "totalMinutes">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(timesheetsTable)
        .set(values)
        .where(eq(timesheetsTable.id, timesheetId))
        .returning();
    return row ?? null;
}

export async function recalcTimesheetTotalMinutes(timesheetId: string, executor: Executor = db) {
    const [agg] = await executor
        .select({ total: sql<number>`coalesce(sum(${timesheetEntriesTable.workMinutes}), 0)::int` })
        .from(timesheetEntriesTable)
        .where(eq(timesheetEntriesTable.timesheetId, timesheetId));
    const totalMinutes = Number(agg?.total ?? 0);
    return updateTimesheetRow(timesheetId, { totalMinutes }, executor);
}

// ---------------------------------------------------------------- entries

export async function insertTimesheetEntry(values: NewTimesheetEntry, executor: Executor = db) {
    const [row] = await executor.insert(timesheetEntriesTable).values(values).returning();
    if (!row) throw new Error("Failed to create the timesheet entry.");
    return row;
}

export async function findTimesheetEntryById(
    entryId: string,
    executor: Executor = db,
): Promise<TimesheetEntryRecord | null> {
    const [row] = await executor.select().from(timesheetEntriesTable).where(eq(timesheetEntriesTable.id, entryId));
    return row ?? null;
}

export async function findTimesheetEntryForUpdate(
    entryId: string,
    executor: Executor,
): Promise<TimesheetEntryRecord | null> {
    const [row] = await executor
        .select()
        .from(timesheetEntriesTable)
        .where(eq(timesheetEntriesTable.id, entryId))
        .for("update");
    return row ?? null;
}

export async function updateTimesheetEntryRow(
    entryId: string,
    values: Partial<
        Pick<
            TimesheetEntryRecord,
            "actualDate" | "groupId" | "invoicable" | "itemVal" | "fromTime" | "toTime" | "workMinutes" | "remarks"
        >
    >,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(timesheetEntriesTable)
        .set(values)
        .where(eq(timesheetEntriesTable.id, entryId))
        .returning();
    return row ?? null;
}

export async function deleteTimesheetEntry(entryId: string, executor: Executor = db) {
    const [row] = await executor.delete(timesheetEntriesTable).where(eq(timesheetEntriesTable.id, entryId)).returning();
    return row ?? null;
}

const entryColumns = {
    id: timesheetEntriesTable.id,
    timesheetId: timesheetEntriesTable.timesheetId,
    actualDate: timesheetEntriesTable.actualDate,
    groupId: timesheetEntriesTable.groupId,
    groupName: timesheetGroupsTable.name,
    invoicable: timesheetEntriesTable.invoicable,
    itemVal: timesheetEntriesTable.itemVal,
    fromTime: timesheetEntriesTable.fromTime,
    toTime: timesheetEntriesTable.toTime,
    workMinutes: timesheetEntriesTable.workMinutes,
    remarks: timesheetEntriesTable.remarks,
    createdAt: timesheetEntriesTable.createdAt,
    updatedAt: timesheetEntriesTable.updatedAt,
};

export type TimesheetEntryRow = {
    id: string;
    timesheetId: string;
    actualDate: string;
    groupId: string;
    groupName: string | null;
    invoicable: boolean;
    itemVal: string | null;
    fromTime: string;
    toTime: string;
    workMinutes: number;
    remarks: string | null;
    createdAt: Date;
    updatedAt: Date;
};

export async function listTimesheetEntries(timesheetId: string, executor: Executor = db): Promise<TimesheetEntryRow[]> {
    return (await executor
        .select(entryColumns)
        .from(timesheetEntriesTable)
        .leftJoin(timesheetGroupsTable, eq(timesheetGroupsTable.id, timesheetEntriesTable.groupId))
        .where(eq(timesheetEntriesTable.timesheetId, timesheetId))
        .orderBy(desc(timesheetEntriesTable.actualDate), desc(timesheetEntriesTable.fromTime))) as TimesheetEntryRow[];
}

export async function listTimesheetEntriesPaged(
    timesheetId: string,
    { offset, limit }: { offset: number; limit: number },
    executor: Executor = db,
): Promise<{ items: TimesheetEntryRow[]; total: number }> {
    const where = eq(timesheetEntriesTable.timesheetId, timesheetId);
    const [countRow] = await executor.select({ total: count() }).from(timesheetEntriesTable).where(where);
    const items = (await executor
        .select(entryColumns)
        .from(timesheetEntriesTable)
        .leftJoin(timesheetGroupsTable, eq(timesheetGroupsTable.id, timesheetEntriesTable.groupId))
        .where(where)
        .orderBy(desc(timesheetEntriesTable.actualDate), desc(timesheetEntriesTable.fromTime))
        .offset(offset)
        .limit(limit)) as TimesheetEntryRow[];
    return { items, total: Number(countRow?.total ?? 0) };
}

/** All entries for an employee on a calendar day (any period), for overlap checks. */
export async function listEmployeeEntriesOnDate(
    employeeId: string,
    actualDate: string,
    executor: Executor = db,
): Promise<TimesheetEntryRow[]> {
    return (await executor
        .select(entryColumns)
        .from(timesheetEntriesTable)
        .innerJoin(timesheetsTable, eq(timesheetsTable.id, timesheetEntriesTable.timesheetId))
        .leftJoin(timesheetGroupsTable, eq(timesheetGroupsTable.id, timesheetEntriesTable.groupId))
        .where(and(eq(timesheetsTable.employeeId, employeeId), eq(timesheetEntriesTable.actualDate, actualDate)))
        .orderBy(asc(timesheetEntriesTable.fromTime))) as TimesheetEntryRow[];
}

export async function sumEntryMinutesByDate(
    timesheetId: string,
    executor: Executor = db,
): Promise<{ actualDate: string; minutes: number }[]> {
    const rows = await executor
        .select({
            actualDate: timesheetEntriesTable.actualDate,
            minutes: sql<number>`sum(${timesheetEntriesTable.workMinutes})::int`,
        })
        .from(timesheetEntriesTable)
        .where(eq(timesheetEntriesTable.timesheetId, timesheetId))
        .groupBy(timesheetEntriesTable.actualDate)
        .orderBy(desc(timesheetEntriesTable.actualDate));
    return rows.map((row: { actualDate: string; minutes: number }) => ({
        actualDate: row.actualDate,
        minutes: Number(row.minutes),
    }));
}

export async function findOpenPeriodContainingDate(dateKey: string, executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(timesheetPeriodsTable)
        .where(
            and(
                eq(timesheetPeriodsTable.status, "OPEN"),
                lte(timesheetPeriodsTable.startDate, dateKey),
                gte(timesheetPeriodsTable.endDate, dateKey),
            ),
        )
        .orderBy(desc(timesheetPeriodsTable.startDate))
        .limit(1);
    return row ?? null;
}

export async function findGroupsByIds(ids: readonly string[], executor: Executor = db) {
    if (ids.length === 0) return [];
    return executor
        .select()
        .from(timesheetGroupsTable)
        .where(inArray(timesheetGroupsTable.id, [...ids]));
}

export async function countEntriesForTimesheet(timesheetId: string, executor: Executor = db) {
    const [row] = await executor
        .select({ total: count() })
        .from(timesheetEntriesTable)
        .where(eq(timesheetEntriesTable.timesheetId, timesheetId));
    return Number(row?.total ?? 0);
}

export type TimesheetReviewRow = {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeFirstName: string;
    employeeLastName: string | null;
    departmentId: string | null;
    managerId: string | null;
    teamLeadId: string | null;
    periodId: string;
    periodLabel: string;
    periodStartDate: string;
    periodEndDate: string;
    periodStatus: TimesheetPeriodStatus;
    status: TimesheetStatus;
    submittedAt: Date | null;
    totalMinutes: number;
    createdAt: Date;
};

export async function listTimesheetsForReviewRows(
    filter: {
        scopeCondition: SQL;
        excludeEmployeeId?: string | null;
        status?: TimesheetStatus;
        periodId?: string;
        search?: string;
        offset: number;
        limit: number;
    },
    executor: Executor = db,
): Promise<{ items: TimesheetReviewRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
        filter.scopeCondition,
        filter.excludeEmployeeId ? ne(timesheetsTable.employeeId, filter.excludeEmployeeId) : undefined,
        filter.status ? eq(timesheetsTable.status, filter.status) : undefined,
        filter.periodId ? eq(timesheetsTable.periodId, filter.periodId) : undefined,
    ];
    if (filter.search) {
        const pattern = likePattern(filter.search);
        conditions.push(or(sql`${fullNameSql} ilike ${pattern}`, sql`${employeesTable.employeeCode} ilike ${pattern}`));
    }
    const where = and(...conditions);

    const [countRow] = await executor
        .select({ total: count() })
        .from(timesheetsTable)
        .innerJoin(employeesTable, eq(employeesTable.id, timesheetsTable.employeeId))
        .where(where);

    const rows = await executor
        .select({
            id: timesheetsTable.id,
            employeeId: timesheetsTable.employeeId,
            employeeCode: employeesTable.employeeCode,
            employeeFirstName: employeesTable.firstName,
            employeeLastName: employeesTable.lastName,
            departmentId: employeesTable.departmentId,
            managerId: employeesTable.managerId,
            teamLeadId: employeesTable.teamLeadId,
            periodId: timesheetsTable.periodId,
            periodLabel: timesheetPeriodsTable.label,
            periodStartDate: timesheetPeriodsTable.startDate,
            periodEndDate: timesheetPeriodsTable.endDate,
            periodStatus: timesheetPeriodsTable.status,
            status: timesheetsTable.status,
            submittedAt: timesheetsTable.submittedAt,
            totalMinutes: timesheetsTable.totalMinutes,
            createdAt: timesheetsTable.createdAt,
        })
        .from(timesheetsTable)
        .innerJoin(employeesTable, eq(employeesTable.id, timesheetsTable.employeeId))
        .innerJoin(timesheetPeriodsTable, eq(timesheetPeriodsTable.id, timesheetsTable.periodId))
        .where(where)
        .orderBy(
            sql`(${timesheetsTable.status} = 'SUBMITTED') desc`,
            desc(timesheetsTable.submittedAt),
            desc(timesheetsTable.createdAt),
        )
        .offset(filter.offset)
        .limit(filter.limit);

    return { items: rows, total: Number(countRow?.total ?? 0) };
}

export async function countTimesheetsByStatus(filter: {
    scopeCondition: SQL;
    excludeEmployeeId?: string | null;
    status: TimesheetStatus;
    periodIds?: readonly string[];
}): Promise<number> {
    const [row] = await db
        .select({ total: count() })
        .from(timesheetsTable)
        .innerJoin(employeesTable, eq(employeesTable.id, timesheetsTable.employeeId))
        .where(
            and(
                filter.scopeCondition,
                eq(timesheetsTable.status, filter.status),
                filter.excludeEmployeeId ? ne(timesheetsTable.employeeId, filter.excludeEmployeeId) : undefined,
                filter.periodIds && filter.periodIds.length > 0
                    ? inArray(timesheetsTable.periodId, [...filter.periodIds])
                    : undefined,
            ),
        );
    return Number(row?.total ?? 0);
}

/** Soft helper used by tests / seed cleanup. */
export async function deleteTimesheetsForEmployees(employeeIds: readonly string[], executor: Executor = db) {
    if (employeeIds.length === 0) return;
    await executor.delete(timesheetsTable).where(inArray(timesheetsTable.employeeId, [...employeeIds]));
}

export async function deleteAllPeriodsAndGroups(executor: Executor = db) {
    await executor.delete(timesheetEntriesTable);
    await executor.delete(timesheetsTable);
    await executor.delete(timesheetPeriodsTable);
    await executor.delete(timesheetGroupsTable);
}

export type { TimesheetStatus };
