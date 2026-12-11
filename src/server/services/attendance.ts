import "server-only";
import { PostgresError } from "postgres";
import { ATTENDANCE_POLICY, type CorrectionStatus, type PunchKind } from "@/features/attendance/constants";
import type {
    CreateHolidayInput,
    HrCorrectionInput,
    MonthlyReportQueryInput,
    MonthQueryInput,
    PunchLocation,
    RequestCorrectionData,
    RosterQueryInput,
    ReviewCorrectionInput,
} from "@/features/attendance/schemas";
import {
    assertPunchAllowed,
    evaluateDay,
    PunchRuleError,
    resolvePunchTime,
    summariseDays,
    type AttendanceSummary,
    type DayRecord,
} from "@/features/attendance/utils/attendance-rules";
import { addDays, istDateKey, istInstant, monthRange } from "@/features/attendance/utils/ist";
import {
    monthHasMatrixCode,
    summariseMatrixDays,
    toMatrixCode,
    type MatrixCode,
    type MatrixSummary,
} from "@/features/attendance/utils/matrix-status";
import type { Place } from "@/features/attendance/utils/place";
import { getEmployeeFullName, type EmployeeStatus } from "@/features/employees/constants";
import { leaveByDay, type LeaveOnDay } from "@/features/leave/utils/leave-days";
import { AppError, ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination, type Paginated } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { canAccessEmployee, resolveEmployeeScope } from "@/server/access-control/employee-scope";
import { db, type Transaction } from "@/server/database/client";
import {
    deleteHolidayRow,
    findCorrectionByIdForUpdate,
    findHolidayByDate,
    findHolidayById,
    findLatestPunch,
    findPendingCorrection,
    findPunchById,
    findPunchByKey,
    insertCorrection,
    insertHoliday,
    insertPunch,
    listAttendanceEmployees,
    listCorrections,
    listFlaggedPunches,
    listHolidaysInRange,
    listPunchesForEmployees,
    markPunchReviewed,
    updateCorrectionRow,
    voidPunchesForDay,
    type AttendanceEmployee,
    type AttendanceEmployeeStatusFilter,
    type CorrectionRecord,
    type PunchRecord,
} from "@/server/database/data-store/attendance";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { employeeScopeCondition } from "@/server/database/data-store/employee-scope-filter";
import { findEmployeeById, findEmployeeByIdForUpdate } from "@/server/database/data-store/employees";
import { listApprovedLeaveSpans } from "@/server/services/leave";

type Clock = { now?: Date };

/** Maps a pure-rule violation onto the app's error codes, so it reaches the user as a plain message. */
async function withRules<T>(work: () => Promise<T> | T): Promise<T> {
    try {
        return await work();
    } catch (error) {
        if (error instanceof PunchRuleError) throw new AppError(error.code, error.message);
        throw error;
    }
}

function requireEmployeeId(actor: Actor): string {
    if (!actor.employeeId) throw new ForbiddenError("No employee record is linked to your account.");
    return actor.employeeId;
}

// ---------------------------------------------------------------- shared views

export type PunchView = {
    id: string;
    kind: PunchKind;
    punchedAt: Date;
    source: PunchRecord["source"];
    needsReview: boolean;
    /** Null for punches without a capture (corrections). Coordinates are null unless the status is SHARED. */
    location: ({ status: NonNullable<PunchRecord["locationStatus"]>; accuracyM: number | null } & Place) | null;
};

export type DayView = DayRecord & { punches: PunchView[] };

const toPunchView = (punch: PunchRecord): PunchView => ({
    id: punch.id,
    kind: punch.kind,
    punchedAt: punch.punchedAt,
    source: punch.source,
    needsReview: punch.needsReview,
    location: punch.locationStatus
        ? {
              status: punch.locationStatus,
              city: punch.locationCity,
              state: punch.locationState,
              country: punch.locationCountry,
              accuracyM: punch.locationAccuracyM,
          }
        : null,
});

async function holidayNames(from: string, to: string): Promise<Map<string, string>> {
    return new Map((await listHolidaysInRange(from, to)).map((holiday) => [holiday.date, holiday.name]));
}

type LeaveCalendar = ReadonlyMap<string, LeaveOnDay>;
const NO_LEAVE: LeaveCalendar = new Map();

/** Approved leave for each employee, by date, so the calendar can mark leave days instead of absences. */
async function leaveCalendars(
    employeeIds: readonly string[],
    from: string,
    to: string,
): Promise<ReadonlyMap<string, LeaveCalendar>> {
    if (employeeIds.length === 0) return new Map();
    const spans = await listApprovedLeaveSpans({ employeeIds, from, to });
    const byEmployee = new Map<string, typeof spans>();
    for (const span of spans) byEmployee.set(span.employeeId, [...(byEmployee.get(span.employeeId) ?? []), span]);
    return new Map([...byEmployee].map(([employeeId, own]) => [employeeId, leaveByDay(own, from, to)]));
}

function evaluateRange({
    from,
    to,
    punches,
    holidays,
    leave = NO_LEAVE,
    employment,
    now,
}: {
    from: string;
    to: string;
    punches: readonly PunchRecord[];
    holidays: ReadonlyMap<string, string>;
    leave?: LeaveCalendar;
    employment: { joinDate: string; exitDate: string | null };
    now: Date;
}): DayView[] {
    const byDate = new Map<string, PunchRecord[]>();
    for (const punch of punches) byDate.set(punch.workDate, [...(byDate.get(punch.workDate) ?? []), punch]);

    const today = istDateKey(now);
    const days: DayView[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
        const dayPunches = byDate.get(date) ?? [];
        const record = evaluateDay({
            date,
            punches: dayPunches.map((punch) => ({ kind: punch.kind, at: punch.punchedAt })),
            today,
            now,
            holidayName: holidays.get(date) ?? null,
            leave: leave.get(date) ?? null,
            employment,
        });
        days.push({ ...record, punches: dayPunches.map(toPunchView) });
    }
    return days;
}

const employmentOf = (employee: { dateOfJoining: string; exitDate: string | null }) => ({
    joinDate: employee.dateOfJoining,
    exitDate: employee.exitDate,
});

// ---------------------------------------------------------------- punching

/**
 * The database columns for a punch location. Only the place name is kept: the coordinates have done their job once
 * they have been looked up, and are deliberately not stored.
 */
function locationColumns(location: PunchLocation, place: Place | null) {
    return location.status === "SHARED"
        ? {
              locationStatus: "SHARED" as const,
              locationCity: place?.city ?? null,
              locationState: place?.state ?? null,
              locationCountry: place?.country ?? null,
              locationAccuracyM: location.accuracy ?? null,
          }
        : {
              locationStatus: location.status,
              locationCity: null,
              locationState: null,
              locationCountry: null,
              locationAccuracyM: null,
          };
}

export async function recordPunch({
    actor,
    input,
    now = new Date(),
    resolvePlace,
}: {
    actor: Actor;
    /** Turns the shared position into a city and state. Left out, no place name is recorded. */
    resolvePlace?: (latitude: number, longitude: number) => Promise<Place | null>;
    input: {
        kind: PunchKind;
        idempotencyKey: string;
        deviceTime: Date | null;
        source: "WEB" | "OFFLINE_SYNC";
        location: PunchLocation;
    };
} & Clock): Promise<{ punch: PunchRecord; duplicate: boolean }> {
    const employeeId = requireEmployeeId(actor);
    // Looked up before the transaction, so a slow lookup never holds the employee row locked.
    const place =
        input.location.status === "SHARED" && resolvePlace
            ? await resolvePlace(input.location.latitude, input.location.longitude).catch(() => null)
            : null;

    return withRules(() =>
        db.transaction(async (tx) => {
            // Serialises this employee's punches, so two taps at once cannot both pass the sequence check.
            const employee = await findEmployeeByIdForUpdate(employeeId, tx);
            if (!employee || employee.status === "EXITED") {
                throw new ForbiddenError("Your employee record is not active.");
            }

            const existing = await findPunchByKey(employeeId, input.idempotencyKey, tx);
            if (existing) return { punch: existing, duplicate: true };

            const { effectiveAt, reviewReason } = resolvePunchTime({
                serverNow: now,
                deviceTime: input.deviceTime,
                source: input.source,
            });
            const missingLocationReason = input.location.status === "SHARED" ? null : ("NO_LOCATION" as const);
            const previous = await findLatestPunch(employeeId, tx);
            assertPunchAllowed({
                kind: input.kind,
                effectiveAt,
                previous: previous ? { kind: previous.kind, at: previous.punchedAt } : null,
            });

            const punch = await insertPunch(
                {
                    employeeId,
                    kind: input.kind,
                    punchedAt: effectiveAt,
                    serverReceivedAt: now,
                    deviceTime: input.deviceTime,
                    workDate: istDateKey(effectiveAt),
                    source: input.source,
                    idempotencyKey: input.idempotencyKey,
                    // A clock problem is the more serious reason, so it wins over a missing location.
                    needsReview: (reviewReason ?? missingLocationReason) !== null,
                    reviewReason: reviewReason ?? missingLocationReason,
                    ...locationColumns(input.location, place),
                },
                tx,
            );
            return { punch, duplicate: false };
        }),
    );
}

export async function getTodayState({ actor, now = new Date() }: { actor: Actor } & Clock) {
    const employeeId = requireEmployeeId(actor);
    const employee = await findEmployeeById(employeeId);
    if (!employee) throw new NotFoundError("Employee not found.");

    const date = istDateKey(now);
    const [punches, holidays, latest, leave] = await Promise.all([
        listPunchesForEmployees([employeeId], date, date),
        holidayNames(date, date),
        findLatestPunch(employeeId),
        leaveCalendars([employeeId], date, date),
    ]);
    const [day] = evaluateRange({
        from: date,
        to: date,
        punches,
        holidays,
        leave: leave.get(employeeId),
        employment: employmentOf(employee),
        now,
    });
    if (!day) throw new Error("Unable to evaluate today.");

    // After a forgotten clock out the new day still starts with a clock in.
    const openToday = latest?.kind === "IN" && istDateKey(latest.punchedAt) === date;
    return {
        employeeId,
        date,
        day,
        punches: day.punches,
        nextKind: (openToday ? "OUT" : "IN") as PunchKind,
        canPunch: employee.status !== "EXITED",
        shift: { start: ATTENDANCE_POLICY.shiftStart, end: ATTENDANCE_POLICY.shiftEnd },
    };
}

// ---------------------------------------------------------------- reading attendance

export async function getAttendanceMonth({
    actor,
    query,
    now = new Date(),
}: { actor: Actor; query: MonthQueryInput } & Clock) {
    const targetId = query.employeeId ?? requireEmployeeId(actor);
    const employee = await findEmployeeById(targetId);
    if (!employee) throw new NotFoundError("Employee not found.");

    const allowed = canAccessEmployee(
        actor,
        {
            employeeId: employee.id,
            departmentId: employee.departmentId,
            managerId: employee.managerId,
            teamLeadId: employee.teamLeadId,
        },
        "attendance",
        "view",
    );
    if (!allowed) throw new ForbiddenError("You do not have access to this employee's attendance.");

    const { from, to } = monthRange(query.month);
    const [punches, holidays, leave] = await Promise.all([
        listPunchesForEmployees([employee.id], from, to),
        holidayNames(from, to),
        leaveCalendars([employee.id], from, to),
    ]);
    const days = evaluateRange({
        from,
        to,
        punches,
        holidays,
        leave: leave.get(employee.id),
        employment: employmentOf(employee),
        now,
    });

    return {
        employee: {
            id: employee.id,
            employeeCode: employee.employeeCode,
            name: getEmployeeFullName(employee),
            isSelf: employee.id === actor.employeeId,
        },
        month: query.month,
        days,
        summary: summariseDays(days),
    };
}

const EVERYONE_LIMIT = 1000;
const MONTHLY_CHUNK = 100;

async function loadScopedPopulation({
    actor,
    from,
    to,
    search,
    departmentId,
}: {
    actor: Actor;
    from: string;
    to: string;
    search?: string;
    departmentId?: string;
}): Promise<AttendanceEmployee[]> {
    const scope = resolveEmployeeScope(actor, "attendance", "view");
    const { items } = await listAttendanceEmployees({
        scopeCondition: employeeScopeCondition(scope),
        from,
        to,
        search: search || undefined,
        departmentId,
        offset: 0,
        limit: EVERYONE_LIMIT,
    });
    return items;
}

function requireTeamView(actor: Actor) {
    const allowed = ["attendance:view:team", "attendance:view:department", "attendance:view:all"] as const;
    if (!allowed.some((permission) => actor.permissions.has(permission))) {
        throw new ForbiddenError("You do not have permission to view team attendance.");
    }
}

/** Monthly matrix: own row (self) or team / department / company view. */
function requireMonthlyView(actor: Actor) {
    const allowed = [
        "attendance:view:self",
        "attendance:view:team",
        "attendance:view:department",
        "attendance:view:all",
    ] as const;
    if (!allowed.some((permission) => actor.permissions.has(permission))) {
        throw new ForbiddenError("You do not have permission to view the monthly attendance report.");
    }
}

function paginate<T>(items: T[], pagination: { page?: number; pageSize?: number }): Paginated<T> {
    const { page, pageSize, offset } = normalizePagination(pagination);
    return {
        items: items.slice(offset, offset + pageSize),
        total: items.length,
        page,
        pageSize,
        totalPages: getTotalPages(items.length, pageSize),
    };
}

function csvEscape(value: string) {
    if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
    return value;
}

export type RosterItem = {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string | null;
    departmentName: string | null;
    day: DayView;
};

/** Everyone in the caller's attendance scope for one day, with how the day went. */
export async function getDailyRoster({
    actor,
    query,
    now = new Date(),
}: { actor: Actor; query: RosterQueryInput } & Clock) {
    requireTeamView(actor);
    const people = await loadScopedPopulation({
        actor,
        from: query.date,
        to: query.date,
        search: query.search,
        departmentId: query.departmentId,
    });
    const [punches, holidays, leave] = await Promise.all([
        listPunchesForEmployees(
            people.map((person) => person.id),
            query.date,
            query.date,
        ),
        holidayNames(query.date, query.date),
        leaveCalendars(
            people.map((person) => person.id),
            query.date,
            query.date,
        ),
    ]);

    const punchesByEmployee = new Map<string, PunchRecord[]>();
    for (const punch of punches) {
        punchesByEmployee.set(punch.employeeId, [...(punchesByEmployee.get(punch.employeeId) ?? []), punch]);
    }

    const rows: RosterItem[] = people.map((person) => {
        const [day] = evaluateRange({
            from: query.date,
            to: query.date,
            punches: punchesByEmployee.get(person.id) ?? [],
            holidays,
            leave: leave.get(person.id),
            employment: employmentOf(person),
            now,
        });
        if (!day) throw new Error("Unable to evaluate the day.");
        return {
            id: person.id,
            employeeCode: person.employeeCode,
            firstName: person.firstName,
            lastName: person.lastName,
            departmentName: person.departmentName,
            day,
        };
    });

    return { ...paginate(rows, query), counts: summariseDays(rows.map((row) => row.day)), date: query.date };
}

/** One day cell in the monthly matrix (no punch list — DayDetailsPanel loads that via getAttendanceMonth). */
export type ReportDayCell = {
    date: string;
    status: DayRecord["status"];
    code: MatrixCode;
    late: boolean;
    firstIn: Date | null;
    lastOut: Date | null;
    workedMinutes: number;
    holidayName: string | null;
    leaveName: string | null;
    leaveIsPaid: boolean | null;
};

export type ReportItem = {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string | null;
    departmentName: string | null;
    designationName: string | null;
    status: EmployeeStatus;
    days: ReportDayCell[];
    summary: AttendanceSummary;
    matrixSummary: MatrixSummary;
};

function toReportDayCells(days: DayView[]): ReportDayCell[] {
    return days.map((day) => ({
        date: day.date,
        status: day.status,
        code: toMatrixCode(day),
        late: day.late,
        firstIn: day.firstIn,
        lastOut: day.lastOut,
        workedMinutes: day.workedMinutes,
        holidayName: day.holidayName,
        leaveName: day.leaveName,
        leaveIsPaid: day.leaveIsPaid,
    }));
}

function buildReportItem(person: AttendanceEmployee, days: DayView[]): ReportItem {
    return {
        id: person.id,
        employeeCode: person.employeeCode,
        firstName: person.firstName,
        lastName: person.lastName,
        departmentName: person.departmentName,
        designationName: person.designationName,
        status: person.status,
        days: toReportDayCells(days),
        summary: summariseDays(days),
        matrixSummary: summariseMatrixDays(days),
    };
}

async function evaluatePeopleMonth({
    people,
    from,
    to,
    holidays,
    now,
}: {
    people: readonly AttendanceEmployee[];
    from: string;
    to: string;
    holidays: Map<string, string>;
    now: Date;
}): Promise<ReportItem[]> {
    if (people.length === 0) return [];
    const ids = people.map((person) => person.id);
    const [punches, leave] = await Promise.all([listPunchesForEmployees(ids, from, to), leaveCalendars(ids, from, to)]);
    const punchesByEmployee = new Map<string, PunchRecord[]>();
    for (const punch of punches) {
        punchesByEmployee.set(punch.employeeId, [...(punchesByEmployee.get(punch.employeeId) ?? []), punch]);
    }
    return people.map((person) => {
        const days = evaluateRange({
            from,
            to,
            punches: punchesByEmployee.get(person.id) ?? [],
            holidays,
            leave: leave.get(person.id),
            employment: employmentOf(person),
            now,
        });
        return buildReportItem(person, days);
    });
}

type MonthlyPopulationFilter = {
    search?: string;
    departmentId?: string;
    designationId?: string;
    employeeStatus?: AttendanceEmployeeStatusFilter;
};

/**
 * Paginated monthly matrix for the caller's attendance scope (self / team / department / all).
 * SQL-paginates employees; when `attendanceStatus` is set, walks employees in chunks and keeps matches.
 */
export async function getMonthlyReport({
    actor,
    query,
    now = new Date(),
}: { actor: Actor; query: MonthlyReportQueryInput } & Clock) {
    requireMonthlyView(actor);
    const { from, to } = monthRange(query.month);
    const { page, pageSize, offset } = normalizePagination({
        page: query.page,
        pageSize: query.pageSize ?? 10,
    });
    const scope = resolveEmployeeScope(actor, "attendance", "view");
    const scopeCondition = employeeScopeCondition(scope);
    const population: MonthlyPopulationFilter = {
        search: query.search || undefined,
        departmentId: query.departmentId,
        designationId: query.designationId,
        employeeStatus: query.employeeStatus,
    };
    const holidays = await holidayNames(from, to);
    const attendanceStatus = query.attendanceStatus;

    if (!attendanceStatus) {
        const { items: people, total } = await listAttendanceEmployees({
            scopeCondition,
            from,
            to,
            ...population,
            offset,
            limit: pageSize,
        });
        const rows = await evaluatePeopleMonth({ people, from, to, holidays, now });
        return {
            items: rows,
            total,
            page,
            pageSize,
            totalPages: getTotalPages(total, pageSize),
            month: query.month,
            from,
            to,
        };
    }

    // Status filter: scan scoped employees in chunks (one punch/leave query per chunk), then paginate matches.
    const matches: ReportItem[] = [];
    let scanned = 0;
    let knownTotal = 0;
    for (;;) {
        const { items: chunk, total } = await listAttendanceEmployees({
            scopeCondition,
            from,
            to,
            ...population,
            offset: scanned,
            limit: MONTHLY_CHUNK,
        });
        knownTotal = total;
        if (chunk.length === 0) break;
        scanned += chunk.length;
        const evaluated = await evaluatePeopleMonth({ people: chunk, from, to, holidays, now });
        for (const row of evaluated) {
            if (monthHasMatrixCode(row.days, attendanceStatus)) matches.push(row);
        }
        if (scanned >= knownTotal) break;
    }

    return {
        items: matches.slice(offset, offset + pageSize),
        total: matches.length,
        page,
        pageSize,
        totalPages: getTotalPages(matches.length, pageSize),
        month: query.month,
        from,
        to,
    };
}

/** CSV of the monthly matrix (detail codes per day) for everyone matching the current filters and role scope. */
export async function exportMonthlyAttendanceCsv({
    actor,
    query,
    now = new Date(),
}: {
    actor: Actor;
    query: Omit<MonthlyReportQueryInput, "page" | "pageSize">;
} & Clock) {
    requireMonthlyView(actor);
    const { from, to } = monthRange(query.month);
    const all: ReportItem[] = [];
    let page = 1;
    for (;;) {
        const batch = await getMonthlyReport({
            actor,
            query: { ...query, page, pageSize: 50 },
            now,
        });
        all.push(...batch.items);
        if (page >= batch.totalPages || batch.items.length === 0) break;
        page += 1;
        if (page > 500) break;
    }

    const dayHeaders: string[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
        dayHeaders.push(date.slice(8));
    }

    const header = [
        "Employee code",
        "Name",
        "Department",
        "Designation",
        "Emp Status",
        ...dayHeaders,
        "Present",
        "Absent",
        "Late",
        "Holiday",
        "Week Off",
        "On Leave",
        "LWP",
        "Total Working Days",
    ];

    const lines = [
        header.join(","),
        ...all.map((row) => {
            const name = [row.firstName, row.lastName].filter(Boolean).join(" ");
            const byDate = new Map(row.days.map((day) => [day.date, day.code]));
            const dayCodes: string[] = [];
            for (let date = from; date <= to; date = addDays(date, 1)) {
                dayCodes.push(byDate.get(date) ?? "-");
            }
            return [
                row.employeeCode,
                csvEscape(name),
                csvEscape(row.departmentName ?? ""),
                csvEscape(row.designationName ?? ""),
                row.status === "EXITED" ? "Exited" : "Active",
                ...dayCodes,
                row.matrixSummary.present,
                row.matrixSummary.absent,
                row.matrixSummary.late,
                row.matrixSummary.holiday,
                row.matrixSummary.weekOff,
                row.matrixSummary.onLeave,
                row.matrixSummary.lwp,
                row.matrixSummary.totalWorkingDays,
            ].join(",");
        }),
    ];

    return {
        fileName: `monthly-attendance-${query.month}.csv`,
        contentType: "text/csv; charset=utf-8",
        body: lines.join("\n"),
    };
}

// ---------------------------------------------------------------- corrections

function assertCorrectionDay({
    workDate,
    today,
    employee,
    enforceWindow,
}: {
    workDate: string;
    today: string;
    employee: { dateOfJoining: string; exitDate: string | null };
    enforceWindow: boolean;
}) {
    if (workDate >= today) {
        throw new AppError("VALIDATION", "Corrections are for past days. You can still clock in or out today.");
    }
    if (enforceWindow && workDate < addDays(today, -ATTENDANCE_POLICY.correctionWindowDays)) {
        throw new AppError(
            "VALIDATION",
            `Corrections can only be requested for the last ${ATTENDANCE_POLICY.correctionWindowDays} days. Please contact HR.`,
        );
    }
    if (workDate < employee.dateOfJoining) {
        throw new AppError("VALIDATION", "That day is before the employee joined.");
    }
    if (employee.exitDate && workDate > employee.exitDate) {
        throw new AppError("VALIDATION", "That day is after the employee left.");
    }
}

const isUniqueViolation = (error: unknown) =>
    error instanceof PostgresError
        ? error.code === "23505"
        : typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";

/** Replaces the day's punches with the corrected pair. Old punches stay in the table as voided history. */
async function applyCorrection(tx: Transaction, correction: CorrectionRecord) {
    const voided = await voidPunchesForDay(correction.employeeId, correction.workDate, tx);
    const now = new Date();
    const base = {
        employeeId: correction.employeeId,
        workDate: correction.workDate,
        source: "CORRECTION" as const,
        correctionId: correction.id,
        serverReceivedAt: now,
    };
    await insertPunch(
        { ...base, kind: "IN", punchedAt: correction.clockIn, idempotencyKey: `correction:${correction.id}:in` },
        tx,
    );
    await insertPunch(
        { ...base, kind: "OUT", punchedAt: correction.clockOut, idempotencyKey: `correction:${correction.id}:out` },
        tx,
    );
    return voided;
}

const summarisePunches = (punches: readonly { kind: string; punchedAt: Date }[]) =>
    punches.map((punch) => `${punch.kind} ${punch.punchedAt.toISOString()}`);

export async function requestCorrection({
    actor,
    input,
    now = new Date(),
}: { actor: Actor; input: RequestCorrectionData } & Clock) {
    const employeeId = requireEmployeeId(actor);
    try {
        return await db.transaction(async (tx) => {
            const employee = await findEmployeeByIdForUpdate(employeeId, tx);
            if (!employee || employee.status === "EXITED")
                throw new ForbiddenError("Your employee record is not active.");
            assertCorrectionDay({
                workDate: input.workDate,
                today: istDateKey(now),
                employee,
                enforceWindow: true,
            });
            if (await findPendingCorrection(employeeId, input.workDate, tx)) {
                throw new ConflictError("You already have a pending correction for that day.");
            }

            const correction = await insertCorrection(
                {
                    employeeId,
                    workDate: input.workDate,
                    clockIn: istInstant(input.workDate, input.clockInTime),
                    clockOut: istInstant(input.workDate, input.clockOutTime),
                    reason: input.reason,
                    requestedByUserId: actor.userId,
                },
                tx,
            );
            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "ATTENDANCE_CORRECTION_REQUESTED",
                    entityType: "attendance_correction",
                    entityId: correction.id,
                    after: {
                        employeeId,
                        workDate: correction.workDate,
                        clockIn: correction.clockIn,
                        clockOut: correction.clockOut,
                    },
                },
                tx,
            );
            return correction;
        });
    } catch (error) {
        if (isUniqueViolation(error)) throw new ConflictError("You already have a pending correction for that day.");
        throw error;
    }
}

export async function cancelCorrection({ actor, correctionId }: { actor: Actor; correctionId: string }) {
    return db.transaction(async (tx) => {
        const correction = await findCorrectionByIdForUpdate(correctionId, tx);
        if (!correction) throw new NotFoundError("Correction request not found.");
        if (correction.employeeId !== actor.employeeId) {
            throw new ForbiddenError("You can only cancel your own requests.");
        }
        if (correction.status !== "PENDING") throw new ConflictError("This request has already been decided.");

        const updated = await updateCorrectionRow(correctionId, { status: "CANCELLED" }, tx);
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "ATTENDANCE_CORRECTION_CANCELLED",
                entityType: "attendance_correction",
                entityId: correctionId,
                after: { workDate: correction.workDate },
            },
            tx,
        );
        return updated ?? correction;
    });
}

function requireCorrectPermission(actor: Actor) {
    if (!actor.permissions.has("attendance:correct")) {
        throw new ForbiddenError("Only HR can review attendance corrections.");
    }
}

export async function reviewCorrection({ actor, input }: { actor: Actor; input: ReviewCorrectionInput } & Clock) {
    requireCorrectPermission(actor);

    return db.transaction(async (tx) => {
        const correction = await findCorrectionByIdForUpdate(input.correctionId, tx);
        if (!correction) throw new NotFoundError("Correction request not found.");
        // Nobody signs off their own attendance.
        if (correction.employeeId === actor.employeeId) {
            throw new ForbiddenError("You cannot review your own correction request.");
        }
        if (correction.status !== "PENDING") throw new ConflictError("This request has already been decided.");

        const decidedAt = new Date();
        if (input.decision === "REJECT") {
            const updated = await updateCorrectionRow(
                correction.id,
                {
                    status: "REJECTED",
                    reviewedByUserId: actor.userId,
                    reviewedAt: decidedAt,
                    reviewNote: input.note ?? null,
                },
                tx,
            );
            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "ATTENDANCE_CORRECTION_REJECTED",
                    entityType: "attendance_correction",
                    entityId: correction.id,
                    after: {
                        employeeId: correction.employeeId,
                        workDate: correction.workDate,
                        note: input.note ?? null,
                    },
                },
                tx,
            );
            return updated ?? correction;
        }

        const voided = await applyCorrection(tx, correction);
        const updated = await updateCorrectionRow(
            correction.id,
            {
                status: "APPROVED",
                reviewedByUserId: actor.userId,
                reviewedAt: decidedAt,
                reviewNote: input.note ?? null,
            },
            tx,
        );
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "ATTENDANCE_CORRECTED",
                entityType: "employee",
                entityId: correction.employeeId,
                before: { workDate: correction.workDate, punches: summarisePunches(voided) },
                after: {
                    workDate: correction.workDate,
                    punches: summarisePunches([
                        { kind: "IN", punchedAt: correction.clockIn },
                        { kind: "OUT", punchedAt: correction.clockOut },
                    ]),
                    correctionId: correction.id,
                    reason: correction.reason,
                },
            },
            tx,
        );
        return updated ?? correction;
    });
}

/** HR fixing a day directly (for example when a device was down). Recorded as an already-approved correction. */
export async function recordHrCorrection({
    actor,
    input,
    now = new Date(),
}: { actor: Actor; input: HrCorrectionInput & { reason: string } } & Clock) {
    requireCorrectPermission(actor);
    if (input.employeeId === actor.employeeId) {
        throw new ForbiddenError("You cannot correct your own attendance. Ask another HR colleague.");
    }

    return db.transaction(async (tx) => {
        const employee = await findEmployeeByIdForUpdate(input.employeeId, tx);
        if (!employee) throw new NotFoundError("Employee not found.");
        assertCorrectionDay({ workDate: input.workDate, today: istDateKey(now), employee, enforceWindow: false });
        if (await findPendingCorrection(employee.id, input.workDate, tx)) {
            throw new ConflictError("Decide the pending request for that day first.");
        }

        const decidedAt = new Date();
        const correction = await insertCorrection(
            {
                employeeId: employee.id,
                workDate: input.workDate,
                clockIn: istInstant(input.workDate, input.clockInTime),
                clockOut: istInstant(input.workDate, input.clockOutTime),
                reason: input.reason,
                status: "APPROVED",
                requestedByUserId: actor.userId,
                reviewedByUserId: actor.userId,
                reviewedAt: decidedAt,
            },
            tx,
        );
        const voided = await applyCorrection(tx, correction);
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "ATTENDANCE_CORRECTED",
                entityType: "employee",
                entityId: employee.id,
                before: { workDate: correction.workDate, punches: summarisePunches(voided) },
                after: {
                    workDate: correction.workDate,
                    punches: summarisePunches([
                        { kind: "IN", punchedAt: correction.clockIn },
                        { kind: "OUT", punchedAt: correction.clockOut },
                    ]),
                    correctionId: correction.id,
                    reason: correction.reason,
                    recordedByHr: true,
                },
            },
            tx,
        );
        return correction;
    });
}

export async function listMyCorrections({
    actor,
    filter,
}: {
    actor: Actor;
    filter: { status?: CorrectionStatus; page?: number; pageSize?: number };
}) {
    const employeeId = requireEmployeeId(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listCorrections({ offset, limit: pageSize, employeeId, status: filter.status });
    return { items, total, page, pageSize, totalPages: getTotalPages(total, pageSize) };
}

export async function listCorrectionsForReview({
    actor,
    filter,
}: {
    actor: Actor;
    filter: { status?: CorrectionStatus; page?: number; pageSize?: number };
}) {
    requireCorrectPermission(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listCorrections({ offset, limit: pageSize, status: filter.status });
    return { items, total, page, pageSize, totalPages: getTotalPages(total, pageSize) };
}

// ---------------------------------------------------------------- suspicious punches

export async function listFlagged({
    actor,
    filter,
}: {
    actor: Actor;
    filter: { includeReviewed?: boolean; page?: number; pageSize?: number };
}) {
    requireCorrectPermission(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listFlaggedPunches({
        offset,
        limit: pageSize,
        includeReviewed: filter.includeReviewed ?? false,
    });
    return { items, total, page, pageSize, totalPages: getTotalPages(total, pageSize) };
}

export async function reviewFlaggedPunch({ actor, punchId }: { actor: Actor; punchId: string }) {
    requireCorrectPermission(actor);
    return db.transaction(async (tx) => {
        const punch = await findPunchById(punchId, tx);
        if (!punch || !punch.needsReview) throw new NotFoundError("Flagged punch not found.");
        if (punch.reviewedAt) return punch;

        const updated = await markPunchReviewed(punchId, actor.userId, tx);
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "ATTENDANCE_PUNCH_REVIEWED",
                entityType: "employee",
                entityId: punch.employeeId,
                after: { punchId, reason: punch.reviewReason, punchedAt: punch.punchedAt },
            },
            tx,
        );
        return updated ?? punch;
    });
}

// ---------------------------------------------------------------- holidays

export async function listHolidays({ year }: { year: number }) {
    return listHolidaysInRange(`${year}-01-01`, `${year}-12-31`);
}

export async function createHoliday({ actorUserId, input }: { actorUserId: string | null; input: CreateHolidayInput }) {
    return db.transaction(async (tx) => {
        if (await findHolidayByDate(input.date, tx)) {
            throw new ConflictError("There is already a holiday on that date.");
        }
        const holiday = await insertHoliday({ date: input.date, name: input.name.trim() }, tx);
        await writeAuditLog(
            {
                actorUserId,
                action: "HOLIDAY_CREATED",
                entityType: "holiday",
                entityId: holiday.id,
                after: { date: holiday.date, name: holiday.name },
            },
            tx,
        );
        return holiday;
    });
}

export async function deleteHoliday({ actorUserId, holidayId }: { actorUserId: string | null; holidayId: string }) {
    await db.transaction(async (tx) => {
        const holiday = await findHolidayById(holidayId, tx);
        if (!holiday) throw new NotFoundError("Holiday not found.");
        await deleteHolidayRow(holidayId, tx);
        await writeAuditLog(
            {
                actorUserId,
                action: "HOLIDAY_DELETED",
                entityType: "holiday",
                entityId: holidayId,
                before: { date: holiday.date, name: holiday.name },
            },
            tx,
        );
    });
}
