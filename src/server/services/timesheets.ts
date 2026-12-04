import "server-only";
import { PostgresError } from "postgres";
import { istDateKey } from "@/features/attendance/utils/ist";
import type { TimesheetPeriodStatus, TimesheetStatus } from "@/features/timesheets/constants";
import { EDITABLE_TIMESHEET_STATUSES } from "@/features/timesheets/constants";
import { getEmployeeFullName } from "@/features/employees/constants";
import type {
    CreateGroupData,
    CreatePeriodData,
    DecideTimesheetInput,
    ListMyEntriesInput,
    ListPeriodsInput,
    ListTimesheetsForReviewInput,
    TimesheetEntryData,
    UpdateGroupData,
    UpdateTimesheetEntryData,
} from "@/features/timesheets/schemas";
import { TIMESHEET_STATUS_LABELS } from "@/features/timesheets/constants";
import { buildPeriodLabel } from "@/features/timesheets/utils/period-label";
import { assertNoOverlap, minutesBetween, WorkHoursError } from "@/features/timesheets/utils/work-hours";
import { AppError, ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { canAccessEmployee, resolveEmployeeScope } from "@/server/access-control/employee-scope";
import { db } from "@/server/database/client";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { employeeScopeCondition } from "@/server/database/data-store/employee-scope-filter";
import { findEmployeeById, findEmployeeByIdForUpdate, listDirectory } from "@/server/database/data-store/employees";
import {
    countEntriesForTimesheet,
    countTimesheetsByStatus,
    deleteTimesheetEntry,
    findGroupById,
    findOpenPeriodContainingDate,
    findPeriodById,
    findPeriodByIdForUpdate,
    findTimesheetByEmployeePeriod,
    findTimesheetByEmployeePeriodForUpdate,
    findTimesheetById,
    findTimesheetEntryById,
    findTimesheetEntryForUpdate,
    findTimesheetForUpdate,
    insertGroup,
    insertPeriod,
    insertTimesheet,
    insertTimesheetEntry,
    listEmployeeEntriesOnDate,
    listGroupRows,
    listOpenPeriods,
    listPeriodRows,
    listTimesheetEntriesPaged,
    listTimesheetsForReviewRows,
    recalcTimesheetTotalMinutes,
    sumEntryMinutesByDate,
    updateGroupRow,
    updatePeriodRow,
    updateTimesheetEntryRow,
    updateTimesheetRow,
    type TimesheetEntryRow,
    type TimesheetGroupRecord,
    type TimesheetPeriodRecord,
    type TimesheetRecord,
} from "@/server/database/data-store/timesheets";
import { diffChanges } from "@/server/services/audit-utils";

const TIMESHEET_APPROVE_PERMISSIONS = [
    "timesheet:approve:delegated",
    "timesheet:approve:team",
    "timesheet:approve:department",
    "timesheet:approve:all",
] as const;

type Clock = { now?: Date };

const isUniqueViolation = (error: unknown): boolean => {
    let current: unknown = error;
    for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
        if (current instanceof PostgresError && current.code === "23505") return true;
        const code = (current as { code?: string }).code;
        if (code === "23505") return true;
        current = (current as { cause?: unknown }).cause;
    }
    return false;
};

function requireEmployeeId(actor: Actor): string {
    if (!actor.employeeId) throw new ForbiddenError("No employee record is linked to your account.");
    return actor.employeeId;
}

function requireManage(actor: Actor) {
    if (!actor.permissions.has("timesheet:manage")) {
        throw new ForbiddenError("Only HR can manage timesheet periods and projects.");
    }
}

function canEditSheet(status: TimesheetStatus): boolean {
    return EDITABLE_TIMESHEET_STATUSES.includes(status);
}

async function withWorkHours<T>(work: () => Promise<T> | T): Promise<T> {
    try {
        return await work();
    } catch (error) {
        if (error instanceof WorkHoursError) throw new AppError("VALIDATION", error.message);
        throw error;
    }
}

function toPeriodView(period: TimesheetPeriodRecord) {
    const { createdAt: _c, updatedAt: _u, ...rest } = period;
    return rest;
}

function toGroupView(group: TimesheetGroupRecord) {
    const { createdAt: _c, updatedAt: _u, ...rest } = group;
    return rest;
}

function toEntryView(entry: TimesheetEntryRow) {
    return {
        id: entry.id,
        timesheetId: entry.timesheetId,
        actualDate: entry.actualDate,
        groupId: entry.groupId,
        groupName: entry.groupName,
        invoicable: entry.invoicable,
        itemVal: entry.itemVal,
        fromTime: entry.fromTime,
        toTime: entry.toTime,
        workMinutes: entry.workMinutes,
        remarks: entry.remarks,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
    };
}

export type PeriodView = ReturnType<typeof toPeriodView>;
export type GroupView = ReturnType<typeof toGroupView>;
export type TimesheetEntryView = ReturnType<typeof toEntryView>;

export type TimesheetView = {
    id: string;
    employeeId: string;
    periodId: string;
    status: TimesheetStatus;
    submittedAt: Date | null;
    totalMinutes: number;
    createdAt: Date;
    period: PeriodView | null;
    canEdit: boolean;
    canSubmit: boolean;
};

function toSheetView(sheet: TimesheetRecord, period: TimesheetPeriodRecord | null, isOwner: boolean): TimesheetView {
    return {
        id: sheet.id,
        employeeId: sheet.employeeId,
        periodId: sheet.periodId,
        status: sheet.status,
        submittedAt: sheet.submittedAt,
        totalMinutes: sheet.totalMinutes,
        createdAt: sheet.createdAt,
        period: period ? toPeriodView(period) : null,
        canEdit: isOwner && canEditSheet(sheet.status) && period?.status === "OPEN",
        canSubmit: isOwner && canEditSheet(sheet.status) && period?.status === "OPEN",
    };
}

// ---------------------------------------------------------------- admin: periods & groups

export async function listPeriods({ actor, filter = {} }: { actor: Actor; filter?: ListPeriodsInput }) {
    if (!actor.permissions.has("timesheet:manage") && !actor.permissions.has("timesheet:view:self")) {
        throw new ForbiddenError("You cannot list timesheet periods.");
    }
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listPeriodRows({
        status: filter.status,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map(toPeriodView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function listOpenPeriodsForEmployee({ actor }: { actor: Actor }) {
    requireEmployeeId(actor);
    return (await listOpenPeriods()).map(toPeriodView);
}

export async function createPeriod({ actor, input }: { actor: Actor; input: CreatePeriodData }) {
    requireManage(actor);
    const label = buildPeriodLabel(input.startDate);
    try {
        const period = await insertPeriod({
            label,
            startDate: input.startDate,
            endDate: input.endDate,
            status: "OPEN",
        });
        await writeAuditLog({
            actorUserId: actor.userId,
            action: "TIMESHEET_PERIOD_CREATED",
            entityType: "timesheet_period",
            entityId: period.id,
            after: { label: period.label, startDate: period.startDate, endDate: period.endDate, status: period.status },
        });
        return toPeriodView(period);
    } catch (error) {
        if (isUniqueViolation(error)) {
            throw new ConflictError("A period with those start and end dates already exists.");
        }
        throw error;
    }
}

export async function closePeriod({ actor, periodId }: { actor: Actor; periodId: string }) {
    requireManage(actor);
    return db.transaction(async (tx) => {
        const period = await findPeriodByIdForUpdate(periodId, tx);
        if (!period) throw new NotFoundError("Period not found.");
        if (period.status === "CLOSED") throw new ConflictError("This period is already closed.");
        const updated = (await updatePeriodRow(periodId, { status: "CLOSED" }, tx)) ?? period;
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "TIMESHEET_PERIOD_CLOSED",
                entityType: "timesheet_period",
                entityId: periodId,
                before: { status: "OPEN" },
                after: { status: "CLOSED", label: period.label },
            },
            tx,
        );
        return toPeriodView(updated);
    });
}

export async function listGroups({ actor, activeOnly = false }: { actor: Actor; activeOnly?: boolean }) {
    if (
        !actor.permissions.has("timesheet:manage") &&
        !actor.permissions.has("timesheet:submit") &&
        !actor.permissions.has("timesheet:view:self")
    ) {
        throw new ForbiddenError("You cannot list timesheet projects.");
    }
    return (await listGroupRows({ activeOnly })).map(toGroupView);
}

export async function createGroup({ actor, input }: { actor: Actor; input: CreateGroupData }) {
    requireManage(actor);
    const group = await insertGroup(input);
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "TIMESHEET_GROUP_CREATED",
        entityType: "timesheet_group",
        entityId: group.id,
        after: { name: group.name, isActive: group.isActive },
    });
    return toGroupView(group);
}

export async function updateGroup({ actor, input }: { actor: Actor; input: UpdateGroupData }) {
    requireManage(actor);
    const existing = await findGroupById(input.groupId);
    if (!existing) throw new NotFoundError("Project not found.");
    const updated = await updateGroupRow(input.groupId, { name: input.name, isActive: input.isActive });
    if (!updated) throw new NotFoundError("Project not found.");
    const changes = diffChanges(
        { name: existing.name, isActive: existing.isActive },
        { name: updated.name, isActive: updated.isActive },
    );
    if (changes) {
        await writeAuditLog({
            actorUserId: actor.userId,
            action: "TIMESHEET_GROUP_UPDATED",
            entityType: "timesheet_group",
            entityId: input.groupId,
            before: changes.before,
            after: changes.after,
        });
    }
    return toGroupView(updated);
}

// ---------------------------------------------------------------- employee: sheet + entries

async function getOrCreateDraftSheet({
    employeeId,
    period,
    tx,
}: {
    employeeId: string;
    period: TimesheetPeriodRecord;
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0];
}): Promise<TimesheetRecord> {
    const existing = await findTimesheetByEmployeePeriodForUpdate(employeeId, period.id, tx);
    if (existing) return existing;
    return insertTimesheet({ employeeId, periodId: period.id, status: "DRAFT", totalMinutes: 0 }, tx);
}

function assertDateInPeriod(actualDate: string, period: TimesheetPeriodRecord) {
    if (actualDate < period.startDate || actualDate > period.endDate) {
        throw new AppError("VALIDATION", "Actual date must fall within the selected period.");
    }
}

async function assertEditableSheet(sheet: TimesheetRecord, period: TimesheetPeriodRecord) {
    if (period.status !== "OPEN") throw new ConflictError("This period is closed.");
    if (!canEditSheet(sheet.status)) {
        throw new ConflictError("Only draft or rejected timesheets can be edited.");
    }
}

async function assertNoDayOverlap({
    employeeId,
    actualDate,
    fromTime,
    toTime,
    excludeEntryId,
    tx,
}: {
    employeeId: string;
    actualDate: string;
    fromTime: string;
    toTime: string;
    excludeEntryId?: string;
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0];
}) {
    const existing = await listEmployeeEntriesOnDate(employeeId, actualDate, tx);
    assertNoOverlap(
        { id: excludeEntryId, fromTime, toTime },
        existing.map((entry) => ({ id: entry.id, fromTime: entry.fromTime, toTime: entry.toTime })),
    );
}

export async function getMyTimesheet({ actor, periodId }: { actor: Actor; periodId?: string }): Promise<TimesheetView> {
    const employeeId = requireEmployeeId(actor);
    let period: TimesheetPeriodRecord | null = null;
    if (periodId) {
        period = await findPeriodById(periodId);
        if (!period) throw new NotFoundError("Period not found.");
    } else {
        period = await findOpenPeriodContainingDate(istDateKey(new Date()));
        if (!period) {
            const open = await listOpenPeriods();
            period = open[0] ?? null;
        }
    }

    if (!period) {
        return {
            id: "",
            employeeId,
            periodId: "",
            status: "DRAFT",
            submittedAt: null,
            totalMinutes: 0,
            createdAt: new Date(),
            period: null,
            canEdit: false,
            canSubmit: false,
        };
    }

    const sheet = await findTimesheetByEmployeePeriod(employeeId, period.id);
    if (!sheet) {
        return {
            id: "",
            employeeId,
            periodId: period.id,
            status: "DRAFT",
            submittedAt: null,
            totalMinutes: 0,
            createdAt: new Date(),
            period: toPeriodView(period),
            canEdit: period.status === "OPEN",
            canSubmit: period.status === "OPEN",
        };
    }
    return toSheetView(sheet, period, true);
}

export async function getTimesheetEntry({
    actor,
    entryId,
}: {
    actor: Actor;
    entryId: string;
}): Promise<TimesheetEntryView & { periodId: string }> {
    const employeeId = requireEmployeeId(actor);
    const entry = await findTimesheetEntryById(entryId);
    if (!entry) throw new NotFoundError("Entry not found.");
    const sheet = await findTimesheetById(entry.timesheetId);
    if (!sheet || sheet.employeeId !== employeeId) {
        throw new ForbiddenError("You can only view your own entries.");
    }
    const { items } = await listTimesheetEntriesPaged(entry.timesheetId, { offset: 0, limit: 1000 });
    const found = items.find((item) => item.id === entryId);
    if (!found) throw new NotFoundError("Entry not found.");
    return { ...toEntryView(found), periodId: sheet.periodId };
}

export async function createTimesheetEntry({ actor, input }: { actor: Actor; input: TimesheetEntryData }) {
    const employeeId = requireEmployeeId(actor);
    return withWorkHours(() =>
        db.transaction(async (tx) => {
            const employee = await findEmployeeByIdForUpdate(employeeId, tx);
            if (!employee || employee.status === "EXITED") {
                throw new ForbiddenError("Your employee record is not active.");
            }
            const period = await findPeriodByIdForUpdate(input.periodId, tx);
            if (!period) throw new NotFoundError("Period not found.");
            assertDateInPeriod(input.actualDate, period);

            const sheet = await getOrCreateDraftSheet({ employeeId, period, tx });
            await assertEditableSheet(sheet, period);

            {
                const group = await findGroupById(input.groupId, tx);
                if (!group || !group.isActive) throw new AppError("VALIDATION", "Choose an active project.");
            }

            const workMinutes = minutesBetween(input.fromTime, input.toTime);
            await assertNoDayOverlap({
                employeeId,
                actualDate: input.actualDate,
                fromTime: input.fromTime,
                toTime: input.toTime,
                tx,
            });

            const entry = await insertTimesheetEntry(
                {
                    timesheetId: sheet.id,
                    actualDate: input.actualDate,
                    groupId: input.groupId,
                    invoicable: input.invoicable,
                    itemVal: input.invoicable ? input.itemVal : null,
                    fromTime: input.fromTime,
                    toTime: input.toTime,
                    workMinutes,
                    remarks: input.remarks,
                },
                tx,
            );

            if (sheet.status === "REJECTED") {
                await updateTimesheetRow(sheet.id, { status: "DRAFT", submittedAt: null }, tx);
            }
            await recalcTimesheetTotalMinutes(sheet.id, tx);

            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "TIMESHEET_ENTRY_CREATED",
                    entityType: "timesheet_entry",
                    entityId: entry.id,
                    after: {
                        periodId: period.id,
                        actualDate: entry.actualDate,
                        fromTime: entry.fromTime,
                        toTime: entry.toTime,
                        workMinutes: entry.workMinutes,
                    },
                },
                tx,
            );
            return entry;
        }),
    );
}

export async function updateTimesheetEntry({ actor, input }: { actor: Actor; input: UpdateTimesheetEntryData }) {
    const employeeId = requireEmployeeId(actor);
    return withWorkHours(() =>
        db.transaction(async (tx) => {
            const employee = await findEmployeeByIdForUpdate(employeeId, tx);
            if (!employee || employee.status === "EXITED") {
                throw new ForbiddenError("Your employee record is not active.");
            }
            const existing = await findTimesheetEntryForUpdate(input.entryId, tx);
            if (!existing) throw new NotFoundError("Entry not found.");

            const sheet = await findTimesheetForUpdate(existing.timesheetId, tx);
            if (!sheet || sheet.employeeId !== employeeId) {
                throw new ForbiddenError("You can only edit your own entries.");
            }
            if (sheet.periodId !== input.periodId) {
                throw new AppError("VALIDATION", "Entry does not belong to this period.");
            }

            const period = await findPeriodByIdForUpdate(input.periodId, tx);
            if (!period) throw new NotFoundError("Period not found.");
            assertDateInPeriod(input.actualDate, period);
            await assertEditableSheet(sheet, period);

            {
                const group = await findGroupById(input.groupId, tx);
                if (!group || !group.isActive) throw new AppError("VALIDATION", "Choose an active project.");
            }

            const workMinutes = minutesBetween(input.fromTime, input.toTime);
            await assertNoDayOverlap({
                employeeId,
                actualDate: input.actualDate,
                fromTime: input.fromTime,
                toTime: input.toTime,
                excludeEntryId: existing.id,
                tx,
            });

            const updated =
                (await updateTimesheetEntryRow(
                    existing.id,
                    {
                        actualDate: input.actualDate,
                        groupId: input.groupId,
                        invoicable: input.invoicable,
                        itemVal: input.invoicable ? input.itemVal : null,
                        fromTime: input.fromTime,
                        toTime: input.toTime,
                        workMinutes,
                        remarks: input.remarks,
                    },
                    tx,
                )) ?? existing;

            if (sheet.status === "REJECTED") {
                await updateTimesheetRow(sheet.id, { status: "DRAFT", submittedAt: null }, tx);
            }
            await recalcTimesheetTotalMinutes(sheet.id, tx);

            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "TIMESHEET_ENTRY_UPDATED",
                    entityType: "timesheet_entry",
                    entityId: updated.id,
                    before: {
                        actualDate: existing.actualDate,
                        fromTime: existing.fromTime,
                        toTime: existing.toTime,
                        workMinutes: existing.workMinutes,
                    },
                    after: {
                        actualDate: updated.actualDate,
                        fromTime: updated.fromTime,
                        toTime: updated.toTime,
                        workMinutes: updated.workMinutes,
                    },
                },
                tx,
            );
            return updated;
        }),
    );
}

export async function removeTimesheetEntry({ actor, entryId }: { actor: Actor; entryId: string }) {
    const employeeId = requireEmployeeId(actor);
    return db.transaction(async (tx) => {
        const existing = await findTimesheetEntryForUpdate(entryId, tx);
        if (!existing) throw new NotFoundError("Entry not found.");
        const sheet = await findTimesheetForUpdate(existing.timesheetId, tx);
        if (!sheet || sheet.employeeId !== employeeId) {
            throw new ForbiddenError("You can only delete your own entries.");
        }
        const period = await findPeriodById(sheet.periodId, tx);
        if (!period) throw new NotFoundError("Period not found.");
        await assertEditableSheet(sheet, period);

        await deleteTimesheetEntry(entryId, tx);
        if (sheet.status === "REJECTED") {
            await updateTimesheetRow(sheet.id, { status: "DRAFT", submittedAt: null }, tx);
        }
        await recalcTimesheetTotalMinutes(sheet.id, tx);

        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "TIMESHEET_ENTRY_DELETED",
                entityType: "timesheet_entry",
                entityId: entryId,
                before: {
                    actualDate: existing.actualDate,
                    fromTime: existing.fromTime,
                    toTime: existing.toTime,
                    workMinutes: existing.workMinutes,
                },
            },
            tx,
        );
        return { entryId };
    });
}

export async function listMyEntries({ actor, filter }: { actor: Actor; filter: ListMyEntriesInput }) {
    const employeeId = requireEmployeeId(actor);
    const period = await findPeriodById(filter.periodId);
    if (!period) throw new NotFoundError("Period not found.");
    const sheet = await findTimesheetByEmployeePeriod(employeeId, period.id);
    const { page, pageSize, offset } = normalizePagination({
        page: filter.page,
        pageSize: filter.pageSize ?? 5,
    });
    if (!sheet) {
        return {
            items: [] as TimesheetEntryView[],
            total: 0,
            page,
            pageSize,
            totalPages: 0,
            totalMinutes: 0,
            dayTotals: [] as { actualDate: string; minutes: number }[],
            sheet: null as TimesheetView | null,
            period: toPeriodView(period),
        };
    }
    const [{ items, total }, dayTotals] = await Promise.all([
        listTimesheetEntriesPaged(sheet.id, { offset, limit: pageSize }),
        sumEntryMinutesByDate(sheet.id),
    ]);
    return {
        items: items.map(toEntryView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
        totalMinutes: sheet.totalMinutes,
        dayTotals,
        sheet: toSheetView(sheet, period, true),
        period: toPeriodView(period),
    };
}

export async function submitTimesheet({
    actor,
    periodId,
    now = new Date(),
}: {
    actor: Actor;
    periodId: string;
} & Clock) {
    const employeeId = requireEmployeeId(actor);
    return db.transaction(async (tx) => {
        const employee = await findEmployeeByIdForUpdate(employeeId, tx);
        if (!employee || employee.status === "EXITED") {
            throw new ForbiddenError("Your employee record is not active.");
        }
        const period = await findPeriodByIdForUpdate(periodId, tx);
        if (!period) throw new NotFoundError("Period not found.");
        if (period.status !== "OPEN") throw new ConflictError("This period is closed.");

        const sheet = await findTimesheetByEmployeePeriodForUpdate(employeeId, periodId, tx);
        if (!sheet) throw new ConflictError("Add at least one entry before submitting.");

        // Idempotent: already submitted is a no-op success.
        if (sheet.status === "SUBMITTED") return sheet;
        if (sheet.status === "APPROVED") throw new ConflictError("This timesheet is already approved.");
        if (!canEditSheet(sheet.status)) {
            throw new ConflictError("Only draft or rejected timesheets can be submitted.");
        }

        const entryCount = await countEntriesForTimesheet(sheet.id, tx);
        if (entryCount < 1) {
            throw new AppError("VALIDATION", "Add at least one entry before submitting.");
        }

        const updated = (await updateTimesheetRow(sheet.id, { status: "SUBMITTED", submittedAt: now }, tx)) ?? sheet;

        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "TIMESHEET_SUBMITTED",
                entityType: "timesheet",
                entityId: sheet.id,
                after: {
                    periodId,
                    totalMinutes: sheet.totalMinutes,
                    entryCount,
                },
            },
            tx,
        );
        return updated;
    });
}

/** Dashboard: current open period covering today (or latest open) + minutes. */
export async function getTimesheetSnapshot({ actor, now = new Date() }: { actor: Actor } & Clock) {
    const today = istDateKey(now);
    let period = actor.employeeId ? await findOpenPeriodContainingDate(today) : null;
    if (!period && actor.employeeId) {
        const open = await listOpenPeriods();
        period = open[0] ?? null;
    }
    let status: TimesheetStatus | null = null;
    let totalMinutes = 0;
    if (actor.employeeId && period) {
        const sheet = await findTimesheetByEmployeePeriod(actor.employeeId, period.id);
        status = sheet?.status ?? "DRAFT";
        totalMinutes = sheet?.totalMinutes ?? 0;
    }
    return {
        period: period ? toPeriodView(period) : null,
        status,
        totalMinutes,
        periodStatus: (period?.status ?? null) as TimesheetPeriodStatus | null,
    };
}

// ---------------------------------------------------------------- approvals

function requireTimesheetApprove(actor: Actor) {
    if (!TIMESHEET_APPROVE_PERMISSIONS.some((permission) => actor.permissions.has(permission))) {
        throw new ForbiddenError("You do not approve timesheets.");
    }
}

function timesheetApprovalBlock(
    actor: Actor,
    target: { employeeId: string; departmentId: string | null; managerId: string | null; teamLeadId: string | null },
): string | null {
    if (target.employeeId === actor.employeeId) return "You cannot decide your own timesheet.";
    if (!canAccessEmployee(actor, target, "timesheet", "approve")) {
        return "You are not an approver for this employee.";
    }
    return null;
}

export type ReviewTimesheetView = {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    periodId: string;
    periodLabel: string;
    periodStartDate: string;
    periodEndDate: string;
    status: TimesheetStatus;
    statusLabel: string;
    submittedAt: string | null;
    totalMinutes: number;
    canDecide: boolean;
    blockedReason: string | null;
};

export async function listTimesheetsForReview({
    actor,
    filter,
}: {
    actor: Actor;
    filter: ListTimesheetsForReviewInput;
}) {
    requireTimesheetApprove(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const scope = resolveEmployeeScope(actor, "timesheet", "approve");
    const { items, total } = await listTimesheetsForReviewRows({
        offset,
        limit: pageSize,
        scopeCondition: employeeScopeCondition(scope),
        excludeEmployeeId: actor.employeeId,
        status: filter.status ?? "SUBMITTED",
        periodId: filter.periodId,
        search: filter.search || undefined,
    });
    const rows: ReviewTimesheetView[] = items.map((row) => {
        const target = {
            employeeId: row.employeeId,
            departmentId: row.departmentId,
            managerId: row.managerId,
            teamLeadId: row.teamLeadId,
        };
        const block = row.status === "SUBMITTED" ? timesheetApprovalBlock(actor, target) : null;
        return {
            id: row.id,
            employeeId: row.employeeId,
            employeeCode: row.employeeCode,
            employeeName: getEmployeeFullName({
                firstName: row.employeeFirstName,
                lastName: row.employeeLastName,
            }),
            periodId: row.periodId,
            periodLabel: row.periodLabel,
            periodStartDate: row.periodStartDate,
            periodEndDate: row.periodEndDate,
            status: row.status,
            statusLabel: TIMESHEET_STATUS_LABELS[row.status],
            submittedAt: row.submittedAt?.toISOString() ?? null,
            totalMinutes: row.totalMinutes,
            canDecide: row.status === "SUBMITTED" && block === null,
            blockedReason: block,
        };
    });
    return { items: rows, total, page, pageSize, totalPages: getTotalPages(total, pageSize) };
}

export async function countPendingTimesheetApprovals({ actor }: { actor: Actor }): Promise<number> {
    if (!TIMESHEET_APPROVE_PERMISSIONS.some((permission) => actor.permissions.has(permission))) return 0;
    const scope = resolveEmployeeScope(actor, "timesheet", "approve");
    return countTimesheetsByStatus({
        scopeCondition: employeeScopeCondition(scope),
        excludeEmployeeId: actor.employeeId,
        status: "SUBMITTED",
    });
}

/** People in the caller's view scope who still need to submit for open periods. */
export async function countOpenTimesheetWorkload({ actor }: { actor: Actor }): Promise<number> {
    const canView = (["timesheet:view:team", "timesheet:view:department", "timesheet:view:all"] as const).some((p) =>
        actor.permissions.has(p),
    );
    if (!canView) return 0;

    const open = await listOpenPeriods();
    if (open.length === 0) return 0;

    const scope = resolveEmployeeScope(actor, "timesheet", "view");
    // Drop self from the workload view so managers don't count their own draft.
    const scoped = {
        ...scope,
        selfEmployeeId: null as string | null,
    };
    const { items: people } = await listDirectory({
        offset: 0,
        limit: 2000,
        excludeExited: true,
        scopeCondition: employeeScopeCondition(scoped),
    });
    if (people.length === 0) return 0;

    let missing = 0;
    for (const person of people) {
        if (person.id === actor.employeeId) continue;
        for (const period of open) {
            const sheet = await findTimesheetByEmployeePeriod(person.id, period.id);
            if (!sheet || sheet.status === "DRAFT" || sheet.status === "REJECTED") missing += 1;
        }
    }
    return missing;
}

export async function decideTimesheet({ actor, input }: { actor: Actor; input: DecideTimesheetInput }) {
    requireTimesheetApprove(actor);
    return db.transaction(async (tx) => {
        const sheet = await findTimesheetForUpdate(input.timesheetId, tx);
        if (!sheet) throw new NotFoundError("Timesheet not found.");
        const employee = await findEmployeeById(sheet.employeeId, tx);
        if (!employee) throw new NotFoundError("Employee not found.");

        const block = timesheetApprovalBlock(actor, {
            employeeId: employee.id,
            departmentId: employee.departmentId,
            managerId: employee.managerId,
            teamLeadId: employee.teamLeadId,
        });
        if (block) throw new ForbiddenError(block);
        if (sheet.status !== "SUBMITTED") {
            throw new ConflictError("Only submitted timesheets can be decided.");
        }

        const status: TimesheetStatus = input.decision === "APPROVE" ? "APPROVED" : "REJECTED";
        const updated =
            (await updateTimesheetRow(sheet.id, { status }, tx)) ?? ({ ...sheet, status } satisfies TimesheetRecord);

        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: status === "APPROVED" ? "TIMESHEET_APPROVED" : "TIMESHEET_REJECTED",
                entityType: "timesheet",
                entityId: sheet.id,
                before: { status: "SUBMITTED" },
                after: {
                    status,
                    note: input.note ?? null,
                    employeeId: sheet.employeeId,
                    periodId: sheet.periodId,
                },
            },
            tx,
        );
        return updated;
    });
}
