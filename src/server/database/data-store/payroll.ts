import "server-only";
import { and, asc, count, desc, eq, inArray, type SQL } from "drizzle-orm";
import { employeesTable, payrollPeriodsTable, payslipsTable } from "@/drizzle/schemas";
import type { PayrollPeriodStatus, PayslipStatus } from "@/features/payroll/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type PayrollPeriodRecord = typeof payrollPeriodsTable.$inferSelect;
export type NewPayrollPeriod = typeof payrollPeriodsTable.$inferInsert;
export type PayslipRecord = typeof payslipsTable.$inferSelect;
export type NewPayslip = typeof payslipsTable.$inferInsert;

export type PayslipListRow = PayslipRecord & {
    employeeFirstName: string;
    employeeLastName: string | null;
    employeeCode: string;
    periodYear: number;
    periodMonth: number;
    periodLabel: string;
    periodStatus: PayrollPeriodStatus;
};

// ---------------------------------------------------------------- periods

export async function insertPayrollPeriod(values: NewPayrollPeriod, executor: Executor = db) {
    const [row] = await executor.insert(payrollPeriodsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the payroll period.");
    return row;
}

export async function findPayrollPeriodById(
    periodId: string,
    executor: Executor = db,
): Promise<PayrollPeriodRecord | null> {
    const [row] = await executor.select().from(payrollPeriodsTable).where(eq(payrollPeriodsTable.id, periodId));
    return row ?? null;
}

export async function findPayrollPeriodByIdForUpdate(
    periodId: string,
    executor: Executor,
): Promise<PayrollPeriodRecord | null> {
    const [row] = await executor
        .select()
        .from(payrollPeriodsTable)
        .where(eq(payrollPeriodsTable.id, periodId))
        .for("update");
    return row ?? null;
}

export async function findPayrollPeriodByYearMonth(
    year: number,
    month: number,
    executor: Executor = db,
): Promise<PayrollPeriodRecord | null> {
    const [row] = await executor
        .select()
        .from(payrollPeriodsTable)
        .where(and(eq(payrollPeriodsTable.year, year), eq(payrollPeriodsTable.month, month)));
    return row ?? null;
}

export async function updatePayrollPeriodRow(
    periodId: string,
    values: Partial<Pick<PayrollPeriodRecord, "label" | "status">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(payrollPeriodsTable)
        .set(values)
        .where(eq(payrollPeriodsTable.id, periodId))
        .returning();
    return row ?? null;
}

export async function listPayrollPeriodRows(
    filter: { status?: PayrollPeriodStatus; offset?: number; limit?: number } = {},
    executor: Executor = db,
) {
    const conditions: SQL[] = [];
    if (filter.status) conditions.push(eq(payrollPeriodsTable.status, filter.status));
    const where = conditions.length ? and(...conditions) : undefined;

    const [countRow] = await executor.select({ total: count() }).from(payrollPeriodsTable).where(where);
    const total = Number(countRow?.total ?? 0);

    let query = executor
        .select()
        .from(payrollPeriodsTable)
        .where(where)
        .orderBy(desc(payrollPeriodsTable.year), desc(payrollPeriodsTable.month))
        .$dynamic();
    if (filter.offset !== undefined) query = query.offset(filter.offset);
    if (filter.limit !== undefined) query = query.limit(filter.limit);

    return { items: await query, total };
}

// ---------------------------------------------------------------- payslips

export async function insertPayslip(values: NewPayslip, executor: Executor = db) {
    const [row] = await executor.insert(payslipsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the payslip.");
    return row;
}

export async function findPayslipById(payslipId: string, executor: Executor = db): Promise<PayslipRecord | null> {
    const [row] = await executor.select().from(payslipsTable).where(eq(payslipsTable.id, payslipId));
    return row ?? null;
}

export async function findPayslipByIdForUpdate(payslipId: string, executor: Executor): Promise<PayslipRecord | null> {
    const [row] = await executor.select().from(payslipsTable).where(eq(payslipsTable.id, payslipId)).for("update");
    return row ?? null;
}

export async function findPayslipByEmployeePeriod(
    employeeId: string,
    periodId: string,
    executor: Executor = db,
): Promise<PayslipRecord | null> {
    const [row] = await executor
        .select()
        .from(payslipsTable)
        .where(and(eq(payslipsTable.employeeId, employeeId), eq(payslipsTable.periodId, periodId)));
    return row ?? null;
}

export async function findPayslipByEmployeePeriodForUpdate(
    employeeId: string,
    periodId: string,
    executor: Executor,
): Promise<PayslipRecord | null> {
    const [row] = await executor
        .select()
        .from(payslipsTable)
        .where(and(eq(payslipsTable.employeeId, employeeId), eq(payslipsTable.periodId, periodId)))
        .for("update");
    return row ?? null;
}

export async function updatePayslipRow(
    payslipId: string,
    values: Partial<
        Pick<
            PayslipRecord,
            | "status"
            | "currency"
            | "gross"
            | "net"
            | "basic"
            | "hra"
            | "allowances"
            | "deductions"
            | "bonus"
            | "exGratia"
            | "notes"
            | "fileKey"
            | "fileName"
            | "fileSize"
            | "contentType"
            | "uploadedByUserId"
            | "publishedAt"
            | "publishedByUserId"
        >
    >,
    executor: Executor = db,
) {
    const [row] = await executor.update(payslipsTable).set(values).where(eq(payslipsTable.id, payslipId)).returning();
    return row ?? null;
}

const payslipSelect = {
    id: payslipsTable.id,
    employeeId: payslipsTable.employeeId,
    periodId: payslipsTable.periodId,
    status: payslipsTable.status,
    currency: payslipsTable.currency,
    gross: payslipsTable.gross,
    net: payslipsTable.net,
    basic: payslipsTable.basic,
    hra: payslipsTable.hra,
    allowances: payslipsTable.allowances,
    deductions: payslipsTable.deductions,
    bonus: payslipsTable.bonus,
    exGratia: payslipsTable.exGratia,
    notes: payslipsTable.notes,
    fileKey: payslipsTable.fileKey,
    fileName: payslipsTable.fileName,
    fileSize: payslipsTable.fileSize,
    contentType: payslipsTable.contentType,
    uploadedByUserId: payslipsTable.uploadedByUserId,
    publishedAt: payslipsTable.publishedAt,
    publishedByUserId: payslipsTable.publishedByUserId,
    createdAt: payslipsTable.createdAt,
    updatedAt: payslipsTable.updatedAt,
    employeeFirstName: employeesTable.firstName,
    employeeLastName: employeesTable.lastName,
    employeeCode: employeesTable.employeeCode,
    periodYear: payrollPeriodsTable.year,
    periodMonth: payrollPeriodsTable.month,
    periodLabel: payrollPeriodsTable.label,
    periodStatus: payrollPeriodsTable.status,
};

async function listPayslipRows(conditions: SQL[], filter: { offset?: number; limit?: number }, executor: Executor) {
    const where = conditions.length ? and(...conditions) : undefined;
    const [countRow] = await executor
        .select({ total: count() })
        .from(payslipsTable)
        .innerJoin(employeesTable, eq(employeesTable.id, payslipsTable.employeeId))
        .innerJoin(payrollPeriodsTable, eq(payrollPeriodsTable.id, payslipsTable.periodId))
        .where(where);
    const total = Number(countRow?.total ?? 0);

    let query = executor
        .select(payslipSelect)
        .from(payslipsTable)
        .innerJoin(employeesTable, eq(employeesTable.id, payslipsTable.employeeId))
        .innerJoin(payrollPeriodsTable, eq(payrollPeriodsTable.id, payslipsTable.periodId))
        .where(where)
        .orderBy(desc(payrollPeriodsTable.year), desc(payrollPeriodsTable.month), asc(employeesTable.firstName))
        .$dynamic();
    if (filter.offset !== undefined) query = query.offset(filter.offset);
    if (filter.limit !== undefined) query = query.limit(filter.limit);

    return { items: (await query) as PayslipListRow[], total };
}

export async function listPayslipsForEmployee(
    filter: {
        employeeId: string;
        status?: PayslipStatus;
        year?: number;
        offset?: number;
        limit?: number;
    },
    executor: Executor = db,
) {
    const conditions: SQL[] = [eq(payslipsTable.employeeId, filter.employeeId)];
    if (filter.status) conditions.push(eq(payslipsTable.status, filter.status));
    if (filter.year !== undefined) conditions.push(eq(payrollPeriodsTable.year, filter.year));
    return listPayslipRows(conditions, filter, executor);
}

export async function listPayslipsForPeriod(
    filter: {
        periodId: string;
        status?: PayslipStatus;
        offset?: number;
        limit?: number;
    },
    executor: Executor = db,
) {
    const conditions: SQL[] = [eq(payslipsTable.periodId, filter.periodId)];
    if (filter.status) conditions.push(eq(payslipsTable.status, filter.status));
    return listPayslipRows(conditions, filter, executor);
}

export async function findLatestPublishedPayslipForEmployee(
    employeeId: string,
    executor: Executor = db,
): Promise<PayslipListRow | null> {
    const [row] = await executor
        .select(payslipSelect)
        .from(payslipsTable)
        .innerJoin(employeesTable, eq(employeesTable.id, payslipsTable.employeeId))
        .innerJoin(payrollPeriodsTable, eq(payrollPeriodsTable.id, payslipsTable.periodId))
        .where(and(eq(payslipsTable.employeeId, employeeId), eq(payslipsTable.status, "PUBLISHED")))
        .orderBy(desc(payrollPeriodsTable.year), desc(payrollPeriodsTable.month))
        .limit(1);
    return (row as PayslipListRow | undefined) ?? null;
}

export async function countPayslipsByStatus(filter: {
    periodIds?: readonly string[];
    status?: PayslipStatus;
}): Promise<number> {
    const conditions: SQL[] = [];
    if (filter.periodIds && filter.periodIds.length > 0) {
        conditions.push(inArray(payslipsTable.periodId, [...filter.periodIds]));
    }
    if (filter.status) conditions.push(eq(payslipsTable.status, filter.status));
    const [row] = await db
        .select({ total: count() })
        .from(payslipsTable)
        .where(conditions.length ? and(...conditions) : undefined);
    return Number(row?.total ?? 0);
}

export async function countPayrollPeriodsByStatus(status: PayrollPeriodStatus): Promise<number> {
    const [row] = await db
        .select({ total: count() })
        .from(payrollPeriodsTable)
        .where(eq(payrollPeriodsTable.status, status));
    return Number(row?.total ?? 0);
}
