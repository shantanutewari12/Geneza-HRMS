import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import {
    attendanceCorrectionsTable,
    attendancePunchesTable,
    departmentsTable,
    designationsTable,
    employeesTable,
    holidaysTable,
    usersTable,
} from "@/drizzle/schemas";
import type { CorrectionStatus } from "@/features/attendance/constants";
import type { EmployeeStatus } from "@/features/employees/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type PunchRecord = typeof attendancePunchesTable.$inferSelect;
export type NewPunch = typeof attendancePunchesTable.$inferInsert;
export type CorrectionRecord = typeof attendanceCorrectionsTable.$inferSelect;
export type HolidayRecord = typeof holidaysTable.$inferSelect;

const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
const fullNameSql = sql`concat_ws(' ', ${employeesTable.firstName}, ${employeesTable.lastName})`;
const active = isNull(attendancePunchesTable.voidedAt);

// ---------------------------------------------------------------- punches

export async function insertPunch(values: NewPunch, executor: Executor = db): Promise<PunchRecord> {
    const [row] = await executor.insert(attendancePunchesTable).values(values).returning();
    if (!row) throw new Error("Failed to record the punch.");
    return row;
}

export async function findPunchByKey(
    employeeId: string,
    idempotencyKey: string,
    executor: Executor = db,
): Promise<PunchRecord | null> {
    const [row] = await executor
        .select()
        .from(attendancePunchesTable)
        .where(
            and(
                eq(attendancePunchesTable.employeeId, employeeId),
                eq(attendancePunchesTable.idempotencyKey, idempotencyKey),
            ),
        );
    return row ?? null;
}

export async function findPunchById(punchId: string, executor: Executor = db): Promise<PunchRecord | null> {
    const [row] = await executor.select().from(attendancePunchesTable).where(eq(attendancePunchesTable.id, punchId));
    return row ?? null;
}

/** The newest punch that still counts (not voided by a correction). */
export async function findLatestPunch(employeeId: string, executor: Executor = db): Promise<PunchRecord | null> {
    const [row] = await executor
        .select()
        .from(attendancePunchesTable)
        .where(and(eq(attendancePunchesTable.employeeId, employeeId), active))
        .orderBy(desc(attendancePunchesTable.punchedAt), desc(attendancePunchesTable.createdAt))
        .limit(1);
    return row ?? null;
}

/** Counting punches for several employees across a range of IST days, oldest first. */
export async function listPunchesForEmployees(
    employeeIds: readonly string[],
    from: string,
    to: string,
    executor: Executor = db,
): Promise<PunchRecord[]> {
    if (employeeIds.length === 0) return [];
    return executor
        .select()
        .from(attendancePunchesTable)
        .where(
            and(
                inArray(attendancePunchesTable.employeeId, [...employeeIds]),
                gte(attendancePunchesTable.workDate, from),
                lte(attendancePunchesTable.workDate, to),
                active,
            ),
        )
        .orderBy(asc(attendancePunchesTable.punchedAt));
}

export async function voidPunchesForDay(
    employeeId: string,
    workDate: string,
    executor: Executor,
): Promise<PunchRecord[]> {
    return executor
        .update(attendancePunchesTable)
        .set({ voidedAt: new Date() })
        .where(
            and(
                eq(attendancePunchesTable.employeeId, employeeId),
                eq(attendancePunchesTable.workDate, workDate),
                active,
            ),
        )
        .returning();
}

export async function markPunchReviewed(punchId: string, reviewerUserId: string, executor: Executor = db) {
    const [row] = await executor
        .update(attendancePunchesTable)
        .set({ reviewedByUserId: reviewerUserId, reviewedAt: new Date() })
        .where(eq(attendancePunchesTable.id, punchId))
        .returning();
    return row ?? null;
}

export type FlaggedPunchRow = {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    kind: PunchRecord["kind"];
    punchedAt: Date;
    deviceTime: Date | null;
    serverReceivedAt: Date;
    source: PunchRecord["source"];
    reviewReason: PunchRecord["reviewReason"];
    locationStatus: PunchRecord["locationStatus"];
    locationCity: string | null;
    locationState: string | null;
    locationCountry: string | null;
    locationAccuracyM: number | null;
    reviewedAt: Date | null;
    reviewedByName: string | null;
};

export async function listFlaggedPunches(filter: {
    offset: number;
    limit: number;
    includeReviewed: boolean;
}): Promise<{ items: FlaggedPunchRow[]; total: number }> {
    const where = and(
        eq(attendancePunchesTable.needsReview, true),
        active,
        filter.includeReviewed ? undefined : isNull(attendancePunchesTable.reviewedAt),
    );
    const [items, [totalRow]] = await Promise.all([
        db
            .select({
                id: attendancePunchesTable.id,
                employeeId: attendancePunchesTable.employeeId,
                employeeCode: employeesTable.employeeCode,
                firstName: employeesTable.firstName,
                lastName: employeesTable.lastName,
                kind: attendancePunchesTable.kind,
                punchedAt: attendancePunchesTable.punchedAt,
                deviceTime: attendancePunchesTable.deviceTime,
                serverReceivedAt: attendancePunchesTable.serverReceivedAt,
                source: attendancePunchesTable.source,
                reviewReason: attendancePunchesTable.reviewReason,
                locationStatus: attendancePunchesTable.locationStatus,
                locationCity: attendancePunchesTable.locationCity,
                locationState: attendancePunchesTable.locationState,
                locationCountry: attendancePunchesTable.locationCountry,
                locationAccuracyM: attendancePunchesTable.locationAccuracyM,
                reviewedAt: attendancePunchesTable.reviewedAt,
                reviewedByName: usersTable.name,
            })
            .from(attendancePunchesTable)
            .innerJoin(employeesTable, eq(employeesTable.id, attendancePunchesTable.employeeId))
            .leftJoin(usersTable, eq(usersTable.id, attendancePunchesTable.reviewedByUserId))
            .where(where)
            .orderBy(desc(attendancePunchesTable.punchedAt))
            .limit(filter.limit)
            .offset(filter.offset),
        db.select({ total: count() }).from(attendancePunchesTable).where(where),
    ]);
    return {
        items: items.map(({ firstName, lastName, ...row }) => ({
            ...row,
            employeeName: [firstName, lastName].filter(Boolean).join(" "),
        })),
        total: totalRow?.total ?? 0,
    };
}

// ---------------------------------------------------------------- roster / report population

export type AttendanceEmployee = {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string | null;
    departmentName: string | null;
    designationId: string | null;
    designationName: string | null;
    status: EmployeeStatus;
    dateOfJoining: string;
    exitDate: string | null;
};

/** Emp Status filter for the monthly report: Active = not EXITED; Exited = EXITED. */
export type AttendanceEmployeeStatusFilter = "ACTIVE" | "EXITED";

/**
 * Employees (within `scopeCondition`) who were employed at some point between `from` and `to`, so past days still
 * list people who have since left and future joiners are not shown as absent.
 */
export async function listAttendanceEmployees(filter: {
    scopeCondition: SQL;
    from: string;
    to: string;
    search?: string;
    departmentId?: string;
    designationId?: string;
    employeeStatus?: AttendanceEmployeeStatusFilter;
    offset: number;
    limit: number;
}): Promise<{ items: AttendanceEmployee[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
        filter.scopeCondition,
        lte(employeesTable.dateOfJoining, filter.to),
        or(isNull(employeesTable.exitDate), gte(employeesTable.exitDate, filter.from)),
        filter.departmentId ? eq(employeesTable.departmentId, filter.departmentId) : undefined,
        filter.designationId ? eq(employeesTable.designationId, filter.designationId) : undefined,
        filter.employeeStatus === "EXITED"
            ? eq(employeesTable.status, "EXITED")
            : filter.employeeStatus === "ACTIVE"
              ? sql`${employeesTable.status} <> 'EXITED'`
              : undefined,
    ];
    if (filter.search) {
        const pattern = likePattern(filter.search);
        conditions.push(or(sql`${fullNameSql} ilike ${pattern}`, sql`${employeesTable.employeeCode} ilike ${pattern}`));
    }
    const where = and(...conditions);

    const [items, [totalRow]] = await Promise.all([
        db
            .select({
                id: employeesTable.id,
                employeeCode: employeesTable.employeeCode,
                firstName: employeesTable.firstName,
                lastName: employeesTable.lastName,
                departmentName: departmentsTable.name,
                designationId: employeesTable.designationId,
                designationName: designationsTable.name,
                status: employeesTable.status,
                dateOfJoining: employeesTable.dateOfJoining,
                exitDate: employeesTable.exitDate,
            })
            .from(employeesTable)
            .leftJoin(departmentsTable, eq(departmentsTable.id, employeesTable.departmentId))
            .leftJoin(designationsTable, eq(designationsTable.id, employeesTable.designationId))
            .where(where)
            .orderBy(asc(employeesTable.firstName), asc(employeesTable.lastName), asc(employeesTable.employeeCode))
            .limit(filter.limit)
            .offset(filter.offset),
        db.select({ total: count() }).from(employeesTable).where(where),
    ]);
    return { items, total: totalRow?.total ?? 0 };
}

// ---------------------------------------------------------------- holidays

export async function listHolidaysInRange(from: string, to: string, executor: Executor = db): Promise<HolidayRecord[]> {
    return executor
        .select()
        .from(holidaysTable)
        .where(and(gte(holidaysTable.date, from), lte(holidaysTable.date, to)))
        .orderBy(asc(holidaysTable.date));
}

export async function findHolidayById(holidayId: string, executor: Executor = db): Promise<HolidayRecord | null> {
    const [row] = await executor.select().from(holidaysTable).where(eq(holidaysTable.id, holidayId));
    return row ?? null;
}

export async function findHolidayByDate(date: string, executor: Executor = db): Promise<HolidayRecord | null> {
    const [row] = await executor.select().from(holidaysTable).where(eq(holidaysTable.date, date));
    return row ?? null;
}

export async function insertHoliday(
    values: { date: string; name: string },
    executor: Executor = db,
): Promise<HolidayRecord> {
    const [row] = await executor.insert(holidaysTable).values(values).returning();
    if (!row) throw new Error("Failed to create the holiday.");
    return row;
}

export async function deleteHolidayRow(holidayId: string, executor: Executor = db) {
    await executor.delete(holidaysTable).where(eq(holidaysTable.id, holidayId));
}

// ---------------------------------------------------------------- corrections

export async function insertCorrection(
    values: typeof attendanceCorrectionsTable.$inferInsert,
    executor: Executor = db,
): Promise<CorrectionRecord> {
    const [row] = await executor.insert(attendanceCorrectionsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the correction.");
    return row;
}

export async function findCorrectionByIdForUpdate(
    correctionId: string,
    executor: Transaction,
): Promise<CorrectionRecord | null> {
    const [row] = await executor
        .select()
        .from(attendanceCorrectionsTable)
        .where(eq(attendanceCorrectionsTable.id, correctionId))
        .for("update");
    return row ?? null;
}

export async function findPendingCorrection(
    employeeId: string,
    workDate: string,
    executor: Executor = db,
): Promise<CorrectionRecord | null> {
    const [row] = await executor
        .select()
        .from(attendanceCorrectionsTable)
        .where(
            and(
                eq(attendanceCorrectionsTable.employeeId, employeeId),
                eq(attendanceCorrectionsTable.workDate, workDate),
                eq(attendanceCorrectionsTable.status, "PENDING"),
            ),
        );
    return row ?? null;
}

export async function updateCorrectionRow(
    correctionId: string,
    values: Partial<typeof attendanceCorrectionsTable.$inferInsert>,
    executor: Executor = db,
): Promise<CorrectionRecord | null> {
    const [row] = await executor
        .update(attendanceCorrectionsTable)
        .set(values)
        .where(eq(attendanceCorrectionsTable.id, correctionId))
        .returning();
    return row ?? null;
}

export type CorrectionRow = {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    workDate: string;
    clockIn: Date;
    clockOut: Date;
    reason: string;
    status: CorrectionStatus;
    reviewNote: string | null;
    reviewedAt: Date | null;
    reviewedByName: string | null;
    createdAt: Date;
};

export async function listCorrections(filter: {
    offset: number;
    limit: number;
    employeeId?: string;
    status?: CorrectionStatus;
}): Promise<{ items: CorrectionRow[]; total: number }> {
    const where = and(
        filter.employeeId ? eq(attendanceCorrectionsTable.employeeId, filter.employeeId) : undefined,
        filter.status ? eq(attendanceCorrectionsTable.status, filter.status) : undefined,
    );
    const [items, [totalRow]] = await Promise.all([
        db
            .select({
                id: attendanceCorrectionsTable.id,
                employeeId: attendanceCorrectionsTable.employeeId,
                employeeCode: employeesTable.employeeCode,
                firstName: employeesTable.firstName,
                lastName: employeesTable.lastName,
                workDate: attendanceCorrectionsTable.workDate,
                clockIn: attendanceCorrectionsTable.clockIn,
                clockOut: attendanceCorrectionsTable.clockOut,
                reason: attendanceCorrectionsTable.reason,
                status: attendanceCorrectionsTable.status,
                reviewNote: attendanceCorrectionsTable.reviewNote,
                reviewedAt: attendanceCorrectionsTable.reviewedAt,
                reviewedByName: usersTable.name,
                createdAt: attendanceCorrectionsTable.createdAt,
            })
            .from(attendanceCorrectionsTable)
            .innerJoin(employeesTable, eq(employeesTable.id, attendanceCorrectionsTable.employeeId))
            .leftJoin(usersTable, eq(usersTable.id, attendanceCorrectionsTable.reviewedByUserId))
            .where(where)
            // Pending requests first (oldest first so nothing waits forever), then history newest first.
            .orderBy(
                sql`(${attendanceCorrectionsTable.status} = 'PENDING') desc`,
                sql`case when ${attendanceCorrectionsTable.status} = 'PENDING' then ${attendanceCorrectionsTable.createdAt} end asc`,
                desc(attendanceCorrectionsTable.createdAt),
            )
            .limit(filter.limit)
            .offset(filter.offset),
        db.select({ total: count() }).from(attendanceCorrectionsTable).where(where),
    ]);
    return {
        items: items.map(({ firstName, lastName, ...row }) => ({
            ...row,
            employeeName: [firstName, lastName].filter(Boolean).join(" "),
        })),
        total: totalRow?.total ?? 0,
    };
}
