import "server-only";
import { eq, or, type SQL } from "drizzle-orm";
import { PostgresError } from "postgres";
import { employeesTable } from "@/drizzle/schemas";
import { addDays, istDateKey, monthRange } from "@/features/attendance/utils/ist";
import { getEmployeeFullName, type Gender } from "@/features/employees/constants";
import { LEAVE_POLICY, type LeaveDayPart, type LeaveStatus } from "@/features/leave/constants";
import type {
    AdjustBalanceInput,
    ApplyLeaveData,
    BalanceOverviewInput,
    CarryForwardInput,
    CreateLeaveTypeData,
    DecideLeaveInput,
    HrRecordLeaveInput,
    LeaveCalendarQueryInput,
    ListLeavesInput,
    PreviewLeaveInput,
    UpdateLeaveTypeData,
} from "@/features/leave/schemas";
import {
    assertLeaveRules,
    computeBalance,
    countLeaveDays,
    isLeaveTypeApplicable,
    LeaveRuleError,
    leaveRangesOverlap,
    proratedEntitlement,
} from "@/features/leave/utils/leave-rules";
import { AppError, ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { canAccessEmployee, resolveEmployeeScope, type EmployeeTarget } from "@/server/access-control/employee-scope";
import { db, type Database, type Transaction } from "@/server/database/client";
import { listHolidaysInRange } from "@/server/database/data-store/attendance";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { employeeScopeCondition } from "@/server/database/data-store/employee-scope-filter";
import {
    findEmployeeById,
    findEmployeeByIdForUpdate,
    type EmployeeRecord,
} from "@/server/database/data-store/employees";
import {
    countPendingLeaveRequests,
    ensureBalanceRow,
    ensureBalanceRows,
    findLeaveRequestForUpdate,
    findLeaveTypeByCode,
    findLeaveTypeById,
    findOpenRequestsInRange,
    insertLeaveRequest,
    insertLeaveType,
    listBalanceRows,
    listEmployeesForCarryForward,
    listLeaveEmployees,
    listLeaveRequestRows,
    listLeaveRequestsInRange,
    listLeaveTypeRows,
    sumLeaveDays,
    updateBalanceRow,
    updateLeaveRequestRow,
    updateLeaveTypeRow,
    upsertCarriedForward,
    type LeaveBalanceRecord,
    type LeaveEmployee,
    type LeaveRequestRow,
    type LeaveTypeRecord,
    type LeaveUsageRow,
} from "@/server/database/data-store/leave";
import { diffChanges } from "@/server/services/audit-utils";

type Clock = { now?: Date };

const COUNTED: readonly LeaveStatus[] = ["APPROVED", "PENDING"];

/** Maps a pure-rule violation onto the app's error codes, so it reaches the user as a plain message. */
async function withRules<T>(work: () => Promise<T> | T): Promise<T> {
    try {
        return await work();
    } catch (error) {
        if (error instanceof LeaveRuleError) throw new AppError(error.code, error.message);
        throw error;
    }
}

function requireEmployeeId(actor: Actor): string {
    if (!actor.employeeId) throw new ForbiddenError("No employee record is linked to your account.");
    return actor.employeeId;
}

const currentYear = (now: Date) => Number(istDateKey(now).slice(0, 4));

const isUniqueViolation = (error: unknown) =>
    error instanceof PostgresError
        ? error.code === "23505"
        : typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";

const targetOf = (employee: {
    id: string;
    departmentId: string | null;
    managerId: string | null;
    teamLeadId: string | null;
}): EmployeeTarget => ({
    employeeId: employee.id,
    departmentId: employee.departmentId,
    managerId: employee.managerId,
    teamLeadId: employee.teamLeadId,
});

/** The access target of the employee a request row belongs to (the row's own `id` is the request's). */
const targetOfRow = (row: Pick<LeaveRequestRow, "employeeId" | "departmentId" | "managerId" | "teamLeadId">) =>
    targetOf({
        id: row.employeeId,
        departmentId: row.departmentId,
        managerId: row.managerId,
        teamLeadId: row.teamLeadId,
    });

// ---------------------------------------------------------------- views

export type LeaveTypeView = Omit<LeaveTypeRecord, "createdAt" | "updatedAt">;

const toTypeView = ({ createdAt: _createdAt, updatedAt: _updatedAt, ...type }: LeaveTypeRecord): LeaveTypeView => type;

export type BalanceView = {
    leaveTypeId: string;
    code: string;
    name: string;
    isPaid: boolean;
    /** No allowance to run out of (for example unpaid leave): only the days taken are shown. */
    unlimited: boolean;
    /** Whether a single date can be taken as a first or second half. */
    allowHalfDay: boolean;
    total: number;
    used: number;
    pending: number;
    available: number;
    carriedForward: number;
    adjustment: number;
};

function balanceView({
    type,
    employee,
    year,
    row,
    usage,
}: {
    type: LeaveTypeRecord;
    employee: Pick<LeaveEmployee, "id" | "dateOfJoining">;
    year: number;
    row: LeaveBalanceRecord | undefined;
    usage: readonly LeaveUsageRow[];
}): BalanceView {
    const total = (status: LeaveStatus) =>
        usage
            .filter((item) => item.employeeId === employee.id && item.leaveTypeId === type.id && item.status === status)
            .reduce((sum, item) => sum + item.total, 0);
    const allocated =
        row?.allocated ??
        (type.annualDays === null
            ? 0
            : proratedEntitlement({ annualDays: type.annualDays, year, joinDate: employee.dateOfJoining }));
    const breakdown = computeBalance({
        allocated,
        carriedForward: row?.carriedForward ?? 0,
        adjustment: row?.adjustment ?? 0,
        approved: total("APPROVED"),
        pending: total("PENDING"),
    });
    return {
        leaveTypeId: type.id,
        code: type.code,
        name: type.name,
        isPaid: type.isPaid,
        unlimited: type.annualDays === null,
        allowHalfDay: type.allowHalfDay,
        ...breakdown,
        carriedForward: row?.carriedForward ?? 0,
        adjustment: row?.adjustment ?? 0,
    };
}

/** The types a person is offered: active ones that apply to them, plus retired ones they still have activity on. */
function offeredTypes(
    types: readonly LeaveTypeRecord[],
    employee: { gender: Gender | null },
    activity: ReadonlySet<string>,
) {
    return types.filter((type) => (type.isActive && isLeaveTypeApplicable(type, employee)) || activity.has(type.id));
}

async function balancesFor({
    employee,
    year,
    materialise,
    executor = db,
}: {
    employee: Pick<LeaveEmployee, "id" | "dateOfJoining" | "gender">;
    year: number;
    /** Fix this year's allowance in place, so later changes to a type do not move existing balances. */
    materialise: boolean;
    executor?: Database | Transaction;
}): Promise<BalanceView[]> {
    const types = await listLeaveTypeRows({}, executor);
    if (materialise) {
        await ensureBalanceRows(
            types
                .filter((type) => type.isActive && type.annualDays !== null && isLeaveTypeApplicable(type, employee))
                .map((type) => ({
                    employeeId: employee.id,
                    leaveTypeId: type.id,
                    year,
                    allocated: proratedEntitlement({
                        annualDays: type.annualDays ?? 0,
                        year,
                        joinDate: employee.dateOfJoining,
                    }),
                })),
            executor,
        );
    }
    const [rows, usage] = await Promise.all([
        listBalanceRows([employee.id], year, executor),
        sumLeaveDays([employee.id], year, COUNTED, executor),
    ]);
    const activity = new Set([...rows.map((row) => row.leaveTypeId), ...usage.map((item) => item.leaveTypeId)]);
    return offeredTypes(types, employee, activity).map((type) =>
        balanceView({ type, employee, year, row: rows.find((row) => row.leaveTypeId === type.id), usage }),
    );
}

// ---------------------------------------------------------------- leave types

function requireManageTypes(actor: Actor) {
    if (!actor.permissions.has("leave:manage-types")) {
        throw new ForbiddenError("Only HR can manage leave types.");
    }
}

export async function listLeaveTypes({ activeOnly = false }: { activeOnly?: boolean } = {}) {
    return (await listLeaveTypeRows({ activeOnly })).map(toTypeView);
}

const typeSnapshot = (type: LeaveTypeRecord | CreateLeaveTypeData | UpdateLeaveTypeData) => ({
    name: type.name,
    description: type.description,
    annualDays: type.annualDays,
    carryForwardMax: type.carryForwardMax,
    isPaid: type.isPaid,
    allowHalfDay: type.allowHalfDay,
    countNonWorkingDays: type.countNonWorkingDays,
    minNoticeDays: type.minNoticeDays,
    maxPastDays: type.maxPastDays,
    maxConsecutiveDays: type.maxConsecutiveDays,
    applicableGender: type.applicableGender,
    isActive: type.isActive,
});

export async function createLeaveType({ actor, input }: { actor: Actor; input: CreateLeaveTypeData }) {
    requireManageTypes(actor);
    try {
        return await db.transaction(async (tx) => {
            if (await findLeaveTypeByCode(input.code, tx)) {
                throw new ConflictError(`There is already a leave type with the code ${input.code}.`);
            }
            const created = await insertLeaveType({ code: input.code, ...typeSnapshot(input) }, tx);
            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "LEAVE_TYPE_CREATED",
                    entityType: "leave_type",
                    entityId: created.id,
                    after: { code: created.code, ...typeSnapshot(created) },
                },
                tx,
            );
            return toTypeView(created);
        });
    } catch (error) {
        if (isUniqueViolation(error)) {
            throw new ConflictError(`There is already a leave type with the code ${input.code}.`);
        }
        throw error;
    }
}

export async function updateLeaveType({ actor, input }: { actor: Actor; input: UpdateLeaveTypeData }) {
    requireManageTypes(actor);
    return db.transaction(async (tx) => {
        const existing = await findLeaveTypeById(input.leaveTypeId, tx);
        if (!existing) throw new NotFoundError("Leave type not found.");
        const updated = await updateLeaveTypeRow(existing.id, typeSnapshot(input), tx);
        if (!updated) throw new NotFoundError("Leave type not found.");

        const { before, after } = diffChanges(typeSnapshot(existing), typeSnapshot(updated));
        if (Object.keys(after).length > 0) {
            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "LEAVE_TYPE_UPDATED",
                    entityType: "leave_type",
                    entityId: existing.id,
                    before: { code: existing.code, ...before },
                    after,
                },
                tx,
            );
        }
        return toTypeView(updated);
    });
}

// ---------------------------------------------------------------- balances

export async function getMyBalances({ actor, year, now = new Date() }: { actor: Actor; year?: number } & Clock) {
    const employee = await findEmployeeById(requireEmployeeId(actor));
    if (!employee) throw new NotFoundError("Employee not found.");
    const selected = year ?? currentYear(now);
    // Only the current (or a future) year's allowance is fixed on view; past years are left as they were.
    return {
        year: selected,
        balances: await balancesFor({ employee, year: selected, materialise: selected >= currentYear(now) }),
    };
}

function requireViewPermission(actor: Actor) {
    const allowed = ["leave:view:team", "leave:view:department", "leave:view:all"] as const;
    if (!allowed.some((permission) => actor.permissions.has(permission))) {
        throw new ForbiddenError("You do not have permission to view team leave.");
    }
}

/** Everyone in the caller's view scope with their balances for a year. */
export async function getBalanceOverview({ actor, query }: { actor: Actor; query: BalanceOverviewInput }) {
    requireViewPermission(actor);
    const { page, pageSize, offset } = normalizePagination(query);
    const scope = resolveEmployeeScope(actor, "leave", "view");
    const [{ items, total }, types] = await Promise.all([
        listLeaveEmployees({
            scopeCondition: employeeScopeCondition(scope),
            year: query.year,
            search: query.search || undefined,
            departmentId: query.departmentId,
            offset,
            limit: pageSize,
        }),
        listLeaveTypeRows(),
    ]);
    const ids = items.map((item) => item.id);
    const [rows, usage] = await Promise.all([listBalanceRows(ids, query.year), sumLeaveDays(ids, query.year, COUNTED)]);

    return {
        items: items.map((employee) => {
            const own = rows.filter((row) => row.employeeId === employee.id);
            const activity = new Set([
                ...own.map((row) => row.leaveTypeId),
                ...usage.filter((item) => item.employeeId === employee.id).map((item) => item.leaveTypeId),
            ]);
            return {
                id: employee.id,
                employeeCode: employee.employeeCode,
                name: getEmployeeFullName(employee),
                departmentName: employee.departmentName,
                balances: offeredTypes(types, employee, activity).map((type) =>
                    balanceView({
                        type,
                        employee,
                        year: query.year,
                        row: own.find((row) => row.leaveTypeId === type.id),
                        usage,
                    }),
                ),
            };
        }),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
        year: query.year,
    };
}

// ---------------------------------------------------------------- applying

type Period = {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    dayPart: LeaveDayPart;
};

type Evaluated = {
    type: LeaveTypeRecord;
    days: number;
    year: number;
    /** What would be left after this request, or null when the type has no allowance. */
    remainingAfter: number | null;
};

/**
 * Everything that must hold for a request to be accepted, in one place so applying, previewing and HR recording
 * cannot disagree. Throws a plain-language error for the first rule that fails.
 */
async function evaluateRequest({
    tx,
    employee,
    period,
    today,
    enforceWindow,
    forHr,
}: {
    tx: Transaction;
    employee: EmployeeRecord;
    period: Period;
    today: string;
    enforceWindow: boolean;
    forHr: boolean;
}): Promise<Evaluated> {
    const who = forHr ? "this employee" : "you";
    const type = await findLeaveTypeById(period.leaveTypeId, tx);
    if (!type || !type.isActive) throw new AppError("VALIDATION", "That leave type is not available.");
    if (!isLeaveTypeApplicable(type, employee)) {
        throw new AppError("VALIDATION", `${type.name} does not apply to ${who}.`);
    }

    if (period.startDate < employee.dateOfJoining) {
        throw new AppError("VALIDATION", `That period starts before ${forHr ? "the employee" : "you"} joined.`);
    }
    if (employee.exitDate && period.endDate > employee.exitDate) {
        throw new AppError("VALIDATION", `That period ends after ${forHr ? "the employee" : "your"} last day.`);
    }

    const holidays = new Set(
        (await listHolidaysInRange(period.startDate, period.endDate, tx)).map((holiday) => holiday.date),
    );
    const days = countLeaveDays({
        start: period.startDate,
        end: period.endDate,
        dayPart: period.dayPart,
        holidays,
        countNonWorkingDays: type.countNonWorkingDays,
    });
    assertLeaveRules({ type, ...period, days, today, enforceWindow });

    const clashing = (await findOpenRequestsInRange(employee.id, period.startDate, period.endDate, tx)).find((open) =>
        leaveRangesOverlap(open, period),
    );
    if (clashing) {
        throw new ConflictError(
            `${forHr ? "This employee already has" : "You already have"} ${clashing.status === "APPROVED" ? "approved" : "pending"} leave on some of those dates.`,
        );
    }

    const year = Number(period.startDate.slice(0, 4));
    if (type.annualDays === null) return { type, days, year, remainingAfter: null };

    const row = await ensureBalanceRow(
        { employeeId: employee.id, leaveTypeId: type.id, year },
        { allocated: proratedEntitlement({ annualDays: type.annualDays, year, joinDate: employee.dateOfJoining }) },
        tx,
    );
    const usage = await sumLeaveDays([employee.id], year, COUNTED, tx);
    const balance = balanceView({ type, employee, year, row, usage });
    const remainingAfter = balance.available - days;
    if (remainingAfter < 0) {
        const available = Math.max(0, balance.available);
        throw new ConflictError(
            `Not enough ${type.name} left. ${forHr ? "They have" : "You have"} ${available} ${available === 1 ? "day" : "days"} available and this request needs ${days}.`,
        );
    }
    return { type, days, year, remainingAfter };
}

const requestSnapshot = (request: {
    employeeId: string;
    startDate: string;
    endDate: string;
    dayPart: LeaveDayPart;
    days: number;
}) => ({
    employeeId: request.employeeId,
    startDate: request.startDate,
    endDate: request.endDate,
    dayPart: request.dayPart,
    days: request.days,
});

export async function applyForLeave({
    actor,
    input,
    now = new Date(),
}: { actor: Actor; input: ApplyLeaveData } & Clock) {
    const employeeId = requireEmployeeId(actor);
    return withRules(() =>
        db.transaction(async (tx) => {
            // Locking the employee row makes every request from one person take turns, so the overlap and balance
            // checks below cannot both pass for two requests sent at the same moment.
            const employee = await findEmployeeByIdForUpdate(employeeId, tx);
            if (!employee || employee.status === "EXITED") {
                throw new ForbiddenError("Your employee record is not active.");
            }
            const evaluated = await evaluateRequest({
                tx,
                employee,
                period: input,
                today: istDateKey(now),
                enforceWindow: true,
                forHr: false,
            });
            const request = await insertLeaveRequest(
                {
                    employeeId,
                    leaveTypeId: evaluated.type.id,
                    startDate: input.startDate,
                    endDate: input.endDate,
                    dayPart: input.dayPart,
                    days: evaluated.days,
                    reason: input.reason,
                    requestedByUserId: actor.userId,
                },
                tx,
            );
            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "LEAVE_REQUESTED",
                    entityType: "leave_request",
                    entityId: request.id,
                    after: { ...requestSnapshot(request), type: evaluated.type.code },
                },
                tx,
            );
            return request;
        }),
    );
}

export type LeavePreview =
    { ok: true; days: number; remainingAfter: number | null; typeName: string } | { ok: false; message: string };

/** "What would this request be?" for the application form. It never creates or changes a request. */
export async function previewLeave({
    actor,
    input,
    now = new Date(),
}: { actor: Actor; input: PreviewLeaveInput } & Clock): Promise<LeavePreview> {
    const employeeId = requireEmployeeId(actor);
    const employee = await findEmployeeById(employeeId);
    if (!employee) throw new NotFoundError("Employee not found.");
    const parsed = { ...input, dayPart: input.dayPart ?? "FULL" };
    try {
        return await db.transaction(async (tx) => {
            const evaluated = await evaluateRequest({
                tx,
                employee,
                period: parsed,
                today: istDateKey(now),
                enforceWindow: true,
                forHr: false,
            });
            return {
                ok: true as const,
                days: evaluated.days,
                remainingAfter: evaluated.remainingAfter,
                typeName: evaluated.type.name,
            };
        });
    } catch (error) {
        if (error instanceof LeaveRuleError || error instanceof AppError) {
            return { ok: false, message: error.message };
        }
        throw error;
    }
}

// ---------------------------------------------------------------- cancelling and deciding

export async function cancelLeave({ actor, requestId, now = new Date() }: { actor: Actor; requestId: string } & Clock) {
    return db.transaction(async (tx) => {
        const request = await findLeaveRequestForUpdate(requestId, tx);
        if (!request) throw new NotFoundError("Leave request not found.");

        const isOwner = request.employeeId === actor.employeeId;
        const isHr = actor.permissions.has("leave:override");
        if (!isOwner && !isHr) throw new ForbiddenError("You can only cancel your own leave.");
        if (request.status !== "PENDING" && request.status !== "APPROVED") {
            throw new ConflictError("This request is already closed.");
        }
        if (isOwner && request.status === "APPROVED" && request.startDate <= istDateKey(now)) {
            throw new ConflictError("Leave that has already started can only be cancelled by HR.");
        }

        const updated = await updateLeaveRequestRow(requestId, { status: "CANCELLED" }, tx);
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "LEAVE_CANCELLED",
                entityType: "leave_request",
                entityId: requestId,
                before: { status: request.status },
                after: { status: "CANCELLED", ...requestSnapshot(request), cancelledByHr: !isOwner },
            },
            tx,
        );
        return updated ?? request;
    });
}

const FULL_APPROVAL = ["leave:approve:team", "leave:approve:department", "leave:approve:all"] as const;
const APPROVAL_PERMISSIONS = [...FULL_APPROVAL, "leave:approve:delegated"] as const;

/**
 * Whether the actor may decide this employee's leave. Returns the reason when not, so the queue can say why.
 * Nobody decides their own leave; approvers must be in the employee's chain; team leads only cover short leave.
 */
function approvalBlock(actor: Actor, target: EmployeeTarget, days: number): string | null {
    if (target.employeeId === actor.employeeId) return "You cannot decide your own leave request.";
    if (!canAccessEmployee(actor, target, "leave", "approve")) return "You are not an approver for this employee.";
    const isFullApprover = FULL_APPROVAL.some((permission) => actor.permissions.has(permission));
    if (!isFullApprover && days > LEAVE_POLICY.teamLeadMaxDays) {
        return `Team leads can approve up to ${LEAVE_POLICY.teamLeadMaxDays} days. This needs the reporting manager or HR.`;
    }
    return null;
}

export async function decideLeave({ actor, input }: { actor: Actor; input: DecideLeaveInput }) {
    return db.transaction(async (tx) => {
        const request = await findLeaveRequestForUpdate(input.requestId, tx);
        if (!request) throw new NotFoundError("Leave request not found.");
        const employee = await findEmployeeById(request.employeeId, tx);
        if (!employee) throw new NotFoundError("Employee not found.");

        const block = approvalBlock(actor, targetOf(employee), request.days);
        if (block) throw new ForbiddenError(block);
        if (request.status !== "PENDING") throw new ConflictError("This request has already been decided.");

        const type = await findLeaveTypeById(request.leaveTypeId, tx);
        if (!type) throw new NotFoundError("Leave type not found.");

        const note = input.note ?? null;
        if (input.decision === "APPROVE" && type.annualDays !== null) {
            // The request is already counted as pending, so the balance must not be below zero with it in place.
            const year = Number(request.startDate.slice(0, 4));
            const row = await ensureBalanceRow(
                { employeeId: employee.id, leaveTypeId: type.id, year },
                {
                    allocated: proratedEntitlement({
                        annualDays: type.annualDays,
                        year,
                        joinDate: employee.dateOfJoining,
                    }),
                },
                tx,
            );
            const usage = await sumLeaveDays([employee.id], year, COUNTED, tx);
            if (balanceView({ type, employee, year, row, usage }).available < 0) {
                throw new ConflictError(
                    `The employee no longer has enough ${type.name} left to approve this. Adjust their balance first, or reject the request.`,
                );
            }
        }

        const status: LeaveStatus = input.decision === "APPROVE" ? "APPROVED" : "REJECTED";
        const updated = await updateLeaveRequestRow(
            request.id,
            { status, decidedByUserId: actor.userId, decidedAt: new Date(), decisionNote: note },
            tx,
        );
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: status === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
                entityType: "leave_request",
                entityId: request.id,
                before: { status: request.status },
                after: { status, ...requestSnapshot(request), type: type.code, note },
            },
            tx,
        );
        return updated ?? request;
    });
}

// ---------------------------------------------------------------- lists

export type LeaveRequestView = Omit<LeaveRequestRow, "managerId" | "teamLeadId" | "departmentId">;

const toRequestView = ({
    managerId: _m,
    teamLeadId: _t,
    departmentId: _d,
    ...row
}: LeaveRequestRow): LeaveRequestView => row;

export async function listMyLeaves({
    actor,
    filter,
}: {
    actor: Actor;
    filter: Pick<ListLeavesInput, "status" | "page" | "pageSize">;
}) {
    const employeeId = requireEmployeeId(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listLeaveRequestRows({ offset, limit: pageSize, employeeId, status: filter.status });
    return { items: items.map(toRequestView), total, page, pageSize, totalPages: getTotalPages(total, pageSize) };
}

function requireApprovePermission(actor: Actor) {
    if (!APPROVAL_PERMISSIONS.some((permission) => actor.permissions.has(permission))) {
        throw new ForbiddenError("You do not approve leave.");
    }
}

export type ReviewLeaveView = LeaveRequestView & {
    /** Whether this caller can decide the request now, and if not, why. */
    canDecide: boolean;
    blockedReason: string | null;
};

/** Requests from the people the caller approves for. Pending ones come first. */
export async function listLeavesForReview({ actor, filter }: { actor: Actor; filter: ListLeavesInput }) {
    requireApprovePermission(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const scope = resolveEmployeeScope(actor, "leave", "approve");
    const { items, total } = await listLeaveRequestRows({
        offset,
        limit: pageSize,
        scopeCondition: employeeScopeCondition(scope),
        excludeEmployeeId: actor.employeeId,
        status: filter.status,
        search: filter.search || undefined,
    });
    const rows: ReviewLeaveView[] = items.map((row) => {
        const block = row.status === "PENDING" ? approvalBlock(actor, targetOfRow(row), row.days) : null;
        return { ...toRequestView(row), canDecide: row.status === "PENDING" && block === null, blockedReason: block };
    });
    return { items: rows, total, page, pageSize, totalPages: getTotalPages(total, pageSize) };
}

// ---------------------------------------------------------------- calendar

export type CalendarLeave = {
    requestId: string;
    employeeId: string;
    employeeName: string;
    isSelf: boolean;
    status: "PENDING" | "APPROVED";
    startDate: string;
    endDate: string;
    dayPart: LeaveDayPart;
    /** Only people with a reason to know (the employee, their approvers, HR) see what kind of leave it is. */
    leaveTypeCode: string | null;
    leaveTypeName: string | null;
    days: number | null;
};

/** Who may appear on the caller's calendar: their own scope, plus colleagues in their department (name and dates only). */
function visibleToCaller(actor: Actor, departmentId: string | null): SQL {
    const scope = resolveEmployeeScope(actor, "leave", "view");
    const conditions = [employeeScopeCondition(scope)];
    if (departmentId) conditions.push(eq(employeesTable.departmentId, departmentId));
    return or(...conditions) ?? employeeScopeCondition(scope);
}

async function loadCalendarLeaves({
    actor,
    from,
    to,
    statuses,
}: {
    actor: Actor;
    from: string;
    to: string;
    statuses: readonly ("PENDING" | "APPROVED")[];
}): Promise<CalendarLeave[]> {
    const own = actor.employeeId ? await findEmployeeById(actor.employeeId) : null;
    const rows = await listLeaveRequestsInRange({
        from,
        to,
        statuses,
        visibleCondition: visibleToCaller(actor, own?.departmentId ?? null),
    });

    const result: CalendarLeave[] = [];
    for (const row of rows) {
        const target = targetOfRow(row);
        const isSelf = row.employeeId === actor.employeeId;
        // Someone else's pending request is only meant for the people who will decide it.
        if (row.status === "PENDING" && !isSelf && !canAccessEmployee(actor, target, "leave", "approve")) continue;
        const detailed = isSelf || canAccessEmployee(actor, target, "leave", "view");
        result.push({
            requestId: row.id,
            employeeId: row.employeeId,
            employeeName: row.employeeName,
            isSelf,
            status: row.status as "PENDING" | "APPROVED",
            startDate: row.startDate,
            endDate: row.endDate,
            dayPart: row.dayPart,
            leaveTypeCode: detailed ? row.leaveTypeCode : null,
            leaveTypeName: detailed ? row.leaveTypeName : null,
            days: detailed ? row.days : null,
        });
    }
    return result;
}

export async function getLeaveCalendar({ actor, query }: { actor: Actor; query: LeaveCalendarQueryInput }) {
    const { from, to } = monthRange(query.month);
    const [leaves, holidays] = await Promise.all([
        loadCalendarLeaves({ actor, from, to, statuses: ["APPROVED", "PENDING"] }),
        listHolidaysInRange(from, to),
    ]);
    return {
        month: query.month,
        leaves,
        holidays: holidays.map((holiday) => ({ date: holiday.date, name: holiday.name })),
    };
}

/** The dashboard's leave card: my balances, how many requests wait for me, and who is out soon. */
export async function getLeaveSnapshot({ actor, now = new Date() }: { actor: Actor } & Clock) {
    const today = istDateKey(now);
    const canApprove = APPROVAL_PERMISSIONS.some((permission) => actor.permissions.has(permission));
    const [mine, pendingApprovals, upcoming] = await Promise.all([
        actor.employeeId ? getMyBalances({ actor, now }) : Promise.resolve({ year: currentYear(now), balances: [] }),
        canApprove
            ? countPendingLeaveRequests({
                  scopeCondition: employeeScopeCondition(resolveEmployeeScope(actor, "leave", "approve")),
                  excludeEmployeeId: actor.employeeId,
              })
            : Promise.resolve(null),
        loadCalendarLeaves({ actor, from: today, to: addDays(today, 14), statuses: ["APPROVED"] }),
    ]);
    return { year: mine.year, balances: mine.balances, pendingApprovals, upcoming };
}

// ---------------------------------------------------------------- HR

function requireOverride(actor: Actor) {
    if (!actor.permissions.has("leave:override")) throw new ForbiddenError("Only HR can do this.");
}

/** HR recording leave for someone (for example when it was agreed by phone). Created already approved. */
export async function recordLeaveForEmployee({
    actor,
    input,
    now = new Date(),
}: { actor: Actor; input: HrRecordLeaveInput } & Clock) {
    requireOverride(actor);
    if (input.employeeId === actor.employeeId) {
        throw new ForbiddenError("You cannot record leave for yourself. Ask another HR colleague.");
    }
    const period: Period = { ...input, dayPart: input.dayPart ?? "FULL" };
    return withRules(() =>
        db.transaction(async (tx) => {
            const employee = await findEmployeeByIdForUpdate(input.employeeId, tx);
            if (!employee) throw new NotFoundError("Employee not found.");
            if (employee.status === "EXITED") throw new ConflictError("That employee has left the company.");

            const evaluated = await evaluateRequest({
                tx,
                employee,
                period,
                today: istDateKey(now),
                enforceWindow: false,
                forHr: true,
            });
            const decidedAt = new Date();
            const request = await insertLeaveRequest(
                {
                    employeeId: employee.id,
                    leaveTypeId: evaluated.type.id,
                    startDate: period.startDate,
                    endDate: period.endDate,
                    dayPart: period.dayPart,
                    days: evaluated.days,
                    reason: input.reason,
                    status: "APPROVED",
                    recordedByHr: true,
                    requestedByUserId: actor.userId,
                    decidedByUserId: actor.userId,
                    decidedAt,
                },
                tx,
            );
            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "LEAVE_RECORDED_BY_HR",
                    entityType: "leave_request",
                    entityId: request.id,
                    after: { ...requestSnapshot(request), type: evaluated.type.code, reason: input.reason },
                },
                tx,
            );
            return request;
        }),
    );
}

/** HR adding or taking away days from one person's balance, with the reason on the record. */
export async function adjustBalance({ actor, input }: { actor: Actor; input: AdjustBalanceInput }) {
    requireOverride(actor);
    if (input.employeeId === actor.employeeId) {
        throw new ForbiddenError("You cannot adjust your own balance. Ask another HR colleague.");
    }
    const delta = input.days;

    return db.transaction(async (tx) => {
        const employee = await findEmployeeByIdForUpdate(input.employeeId, tx);
        if (!employee) throw new NotFoundError("Employee not found.");
        const type = await findLeaveTypeById(input.leaveTypeId, tx);
        if (!type) throw new NotFoundError("Leave type not found.");
        if (type.annualDays === null) {
            throw new AppError("VALIDATION", `${type.name} has no balance to adjust.`);
        }

        const row = await ensureBalanceRow(
            { employeeId: employee.id, leaveTypeId: type.id, year: input.year },
            {
                allocated: proratedEntitlement({
                    annualDays: type.annualDays,
                    year: input.year,
                    joinDate: employee.dateOfJoining,
                }),
            },
            tx,
        );
        const usage = await sumLeaveDays([employee.id], input.year, ["APPROVED"], tx);
        const nextAdjustment = row.adjustment + delta;
        const nextTotal = row.allocated + row.carriedForward + nextAdjustment;
        const approved = usage
            .filter((item) => item.leaveTypeId === type.id)
            .reduce((sum, item) => sum + item.total, 0);
        // Taking back days that have already been used would leave a balance that contradicts the approved leave.
        if (nextTotal < approved) {
            throw new ConflictError(
                `${approved} ${approved === 1 ? "day has" : "days have"} already been taken, so the balance cannot go below that.`,
            );
        }

        const updated = await updateBalanceRow(row.id, { adjustment: nextAdjustment }, tx);
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "LEAVE_BALANCE_ADJUSTED",
                entityType: "employee",
                entityId: employee.id,
                before: { type: type.code, year: input.year, adjustment: row.adjustment },
                after: {
                    type: type.code,
                    year: input.year,
                    adjustment: nextAdjustment,
                    change: delta,
                    reason: input.reason,
                },
            },
            tx,
        );
        return updated ?? row;
    });
}

/**
 * Year-end: unused days move into the next year, up to each type's limit. Safe to run again (it sets the carried
 * days rather than adding to them), so a late approval can be picked up by running it once more.
 */
export async function runCarryForward({
    actor,
    input,
    now = new Date(),
}: { actor: Actor; input: CarryForwardInput } & Clock) {
    requireOverride(actor);
    if (input.fromYear > currentYear(now)) {
        throw new AppError("VALIDATION", "Carry forward can only be run for this year or an earlier one.");
    }
    const toYear = input.fromYear + 1;

    return db.transaction(async (tx) => {
        const types = (await listLeaveTypeRows({ activeOnly: true }, tx)).filter(
            (type) => type.annualDays !== null && type.carryForwardMax > 0,
        );
        if (types.length === 0) return { fromYear: input.fromYear, toYear, employees: 0, days: 0, entries: 0 };

        const employees = await listEmployeesForCarryForward(input.fromYear, tx);
        const ids = employees.map((employee) => employee.id);
        const [rows, usage] = await Promise.all([
            listBalanceRows(ids, input.fromYear, tx),
            sumLeaveDays(ids, input.fromYear, ["APPROVED"], tx),
        ]);

        const updates: {
            employeeId: string;
            leaveTypeId: string;
            year: number;
            allocated: number;
            carriedForward: number;
        }[] = [];
        for (const employee of employees) {
            for (const type of types) {
                if (!isLeaveTypeApplicable(type, employee)) continue;
                const balance = balanceView({
                    type,
                    employee,
                    year: input.fromYear,
                    row: rows.find((row) => row.employeeId === employee.id && row.leaveTypeId === type.id),
                    usage,
                });
                const carried = Math.min(Math.max(balance.available + balance.pending, 0), type.carryForwardMax);
                updates.push({
                    employeeId: employee.id,
                    leaveTypeId: type.id,
                    year: toYear,
                    allocated: proratedEntitlement({
                        annualDays: type.annualDays ?? 0,
                        year: toYear,
                        joinDate: employee.dateOfJoining,
                    }),
                    carriedForward: carried,
                });
            }
        }
        await upsertCarriedForward(updates, tx);

        const summary = {
            fromYear: input.fromYear,
            toYear,
            employees: new Set(updates.filter((update) => update.carriedForward > 0).map((update) => update.employeeId))
                .size,
            days: updates.reduce((sum, update) => sum + update.carriedForward, 0),
            entries: updates.length,
        };
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "LEAVE_CARRIED_FORWARD",
                entityType: "leave_balance",
                entityId: `${input.fromYear}`,
                after: { ...summary },
            },
            tx,
        );
        return summary;
    });
}

/** Approved leave per employee, as the spans the attendance calendar marks. */
export async function listApprovedLeaveSpans({
    employeeIds,
    from,
    to,
}: {
    employeeIds: readonly string[];
    from: string;
    to: string;
}) {
    const rows = await listLeaveRequestsInRange({ from, to, statuses: ["APPROVED"], employeeIds });
    return rows.map((row) => ({
        employeeId: row.employeeId,
        startDate: row.startDate,
        endDate: row.endDate,
        dayPart: row.dayPart,
        name: row.leaveTypeName,
        isPaid: row.isPaid,
    }));
}
