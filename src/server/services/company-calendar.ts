import "server-only";
import { COMPANY_EVENT_SCOPE_LABELS, type CompanyEventScope } from "@/features/calendar/constants";
import type {
    calendarMonthSchema,
    createCompanyEventSchema,
    updateCompanyEventSchema,
} from "@/features/calendar/schemas";
import { daysInMonth, parseMonthKey } from "@/features/attendance/utils/ist";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Actor } from "@/server/access-control/actor";
import { listHolidaysInRange } from "@/server/database/data-store/attendance";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { findEmployeeById } from "@/server/database/data-store/employees";
import {
    deleteCompanyEvent,
    findCompanyEventById,
    insertCompanyEvent,
    listVisibleCompanyEventsInRange,
    updateCompanyEventRow,
} from "@/server/database/data-store/self-service";
import type { z } from "zod";

type MonthInput = z.output<typeof calendarMonthSchema>;
type CreateData = z.output<typeof createCompanyEventSchema>;
type UpdateData = z.output<typeof updateCompanyEventSchema>;

export type CalendarHoliday = { id: string; date: string; name: string };
export type CalendarEventView = {
    id: string;
    title: string;
    description: string | null;
    startDate: string;
    endDate: string;
    scope: CompanyEventScope;
    scopeLabel: string;
    departmentId: string | null;
    departmentName: string | null;
};

export type CompanyCalendarMonth = {
    month: string;
    holidays: CalendarHoliday[];
    events: CalendarEventView[];
};

async function actorDepartmentId(actor: Actor): Promise<string | null> {
    if (!actor.employeeId) return null;
    const employee = await findEmployeeById(actor.employeeId);
    return employee?.departmentId ?? null;
}

function toEventView(row: {
    id: string;
    title: string;
    description: string | null;
    startDate: string;
    endDate: string;
    scope: CompanyEventScope;
    departmentId: string | null;
    departmentName: string | null;
}): CalendarEventView {
    return {
        id: row.id,
        title: row.title,
        description: row.description,
        startDate: row.startDate,
        endDate: row.endDate,
        scope: row.scope,
        scopeLabel: COMPANY_EVENT_SCOPE_LABELS[row.scope],
        departmentId: row.departmentId,
        departmentName: row.departmentName,
    };
}

export async function getCompanyCalendarMonth({
    actor,
    input,
}: {
    actor: Actor;
    input: MonthInput;
}): Promise<CompanyCalendarMonth> {
    const parsed = parseMonthKey(input.month);
    if (!parsed) throw new ForbiddenError("Invalid month.");
    const from = `${input.month}-01`;
    const to = `${input.month}-${String(daysInMonth(parsed.year, parsed.month)).padStart(2, "0")}`;
    const departmentId = await actorDepartmentId(actor);

    const [holidays, events] = await Promise.all([
        listHolidaysInRange(from, to),
        listVisibleCompanyEventsInRange({ from, to, departmentId }),
    ]);

    return {
        month: input.month,
        holidays: holidays.map((holiday) => ({ id: holiday.id, date: holiday.date, name: holiday.name })),
        events: events.map(toEventView),
    };
}

export async function createCompanyEvent({ actor, input }: { actor: Actor; input: CreateData }) {
    if (!actor.permissions.has("calendar:manage")) {
        throw new ForbiddenError("Only HR can create company events.");
    }
    const row = await insertCompanyEvent({
        title: input.title,
        description: input.description,
        startDate: input.startDate,
        endDate: input.endDate,
        scope: input.scope,
        departmentId: input.departmentId,
        createdByUserId: actor.userId,
    });
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "COMPANY_EVENT_CREATED",
        entityType: "company_event",
        entityId: row.id,
        after: {
            title: row.title,
            startDate: row.startDate,
            endDate: row.endDate,
            scope: row.scope,
            departmentId: row.departmentId,
        },
    });
    return toEventView({ ...row, departmentName: null });
}

export async function updateCompanyEvent({ actor, input }: { actor: Actor; input: UpdateData }) {
    if (!actor.permissions.has("calendar:manage")) {
        throw new ForbiddenError("Only HR can update company events.");
    }
    const existing = await findCompanyEventById(input.eventId);
    if (!existing) throw new NotFoundError("Event not found.");

    const scope = input.scope ?? existing.scope;
    let departmentId = input.departmentId === undefined ? existing.departmentId : input.departmentId;
    if (scope === "COMPANY") departmentId = null;
    if (scope === "DEPARTMENT" && !departmentId) {
        throw new ForbiddenError("Choose a department for department events.");
    }

    const startDate = input.startDate ?? existing.startDate;
    const endDate = input.endDate ?? existing.endDate;
    if (endDate < startDate) throw new ForbiddenError("End date must be on or after the start date.");

    const updated = await updateCompanyEventRow(input.eventId, {
        title: input.title,
        description: input.description,
        startDate,
        endDate,
        scope,
        departmentId,
    });
    if (!updated) throw new NotFoundError("Event not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "COMPANY_EVENT_UPDATED",
        entityType: "company_event",
        entityId: updated.id,
        before: {
            title: existing.title,
            startDate: existing.startDate,
            endDate: existing.endDate,
            scope: existing.scope,
        },
        after: {
            title: updated.title,
            startDate: updated.startDate,
            endDate: updated.endDate,
            scope: updated.scope,
        },
    });
    return toEventView({ ...updated, departmentName: null });
}

export async function removeCompanyEvent({ actor, eventId }: { actor: Actor; eventId: string }) {
    if (!actor.permissions.has("calendar:manage")) {
        throw new ForbiddenError("Only HR can delete company events.");
    }
    const existing = await findCompanyEventById(eventId);
    if (!existing) throw new NotFoundError("Event not found.");
    await deleteCompanyEvent(eventId);
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "COMPANY_EVENT_DELETED",
        entityType: "company_event",
        entityId: eventId,
        before: {
            title: existing.title,
            startDate: existing.startDate,
            endDate: existing.endDate,
            scope: existing.scope,
        },
    });
    return { eventId };
}
