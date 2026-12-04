import "server-only";
import { getEmployeeFullName } from "@/features/employees/constants";
import {
    PROFILE_CHANGE_STATUS_LABELS,
    PROFILE_CHANGEABLE_FIELD_LABELS,
    PROFILE_CHANGEABLE_FIELDS,
    type ProfileChangeableField,
    type ProfileChangeStatus,
} from "@/features/profile-requests/constants";
import type {
    decideProfileRequestSchema,
    listProfileRequestsSchema,
    submitProfileChangeSchema,
} from "@/features/profile-requests/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { findEmployeeById, findEmployeeByIdForUpdate, updateEmployeeRow } from "@/server/database/data-store/employees";
import {
    findProfileChangeRequestByIdForUpdate,
    insertProfileChangeRequest,
    listProfileChangeRequests,
    updateProfileChangeRequestRow,
} from "@/server/database/data-store/self-service";
import { db } from "@/server/database/client";
import type { z } from "zod";

const isUniqueViolation = (error: unknown): boolean => {
    let current: unknown = error;
    for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
        const code = (current as { code?: string }).code;
        if (code === "23505") return true;
        const message = (current as { message?: string }).message ?? "";
        if (/unique|duplicate/i.test(message)) return true;
        current = (current as { cause?: unknown }).cause;
    }
    return false;
};

type SubmitData = z.output<typeof submitProfileChangeSchema>;
type ListInput = z.output<typeof listProfileRequestsSchema>;
type DecideData = z.output<typeof decideProfileRequestSchema>;

export type ProfileRequestView = {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    status: ProfileChangeStatus;
    statusLabel: string;
    requestedChanges: Partial<Record<ProfileChangeableField, string | null>>;
    changeLabels: Array<{ field: ProfileChangeableField; label: string; value: string | null }>;
    note: string | null;
    decisionNote: string | null;
    reviewedAt: string | null;
    createdAt: string;
};

function requireEmployeeId(actor: Actor): string {
    if (!actor.employeeId) throw new ForbiddenError("No employee record is linked to your account.");
    return actor.employeeId;
}

function canReview(actor: Actor) {
    return actor.permissions.has("employee:manage");
}

function pickChanges(raw: Record<string, string | null | undefined>) {
    const changes: Partial<Record<ProfileChangeableField, string | null>> = {};
    for (const field of PROFILE_CHANGEABLE_FIELDS) {
        if (raw[field] !== undefined) changes[field] = raw[field] ?? null;
    }
    return changes;
}

function toView(row: {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeFirstName: string;
    employeeLastName: string | null;
    status: ProfileChangeStatus;
    requestedChanges: Record<string, string | null>;
    note: string | null;
    decisionNote: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
}): ProfileRequestView {
    const requestedChanges = pickChanges(row.requestedChanges);
    return {
        id: row.id,
        employeeId: row.employeeId,
        employeeCode: row.employeeCode,
        employeeName: getEmployeeFullName({
            firstName: row.employeeFirstName,
            lastName: row.employeeLastName,
        }),
        status: row.status,
        statusLabel: PROFILE_CHANGE_STATUS_LABELS[row.status],
        requestedChanges,
        changeLabels: (Object.keys(requestedChanges) as ProfileChangeableField[]).map((field) => ({
            field,
            label: PROFILE_CHANGEABLE_FIELD_LABELS[field],
            value: requestedChanges[field] ?? null,
        })),
        note: row.note,
        decisionNote: row.decisionNote,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
    };
}

export async function listMyProfileRequests({ actor, filter }: { actor: Actor; filter: ListInput }) {
    const employeeId = requireEmployeeId(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listProfileChangeRequests({
        employeeId,
        status: filter.status,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map(toView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function listProfileRequestsForReview({ actor, filter }: { actor: Actor; filter: ListInput }) {
    if (!canReview(actor)) throw new ForbiddenError("Only HR can review profile change requests.");
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listProfileChangeRequests({
        status: filter.status ?? "PENDING",
        offset,
        limit: pageSize,
    });
    return {
        items: items.map(toView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function submitProfileChangeRequest({ actor, input }: { actor: Actor; input: SubmitData }) {
    const employeeId = requireEmployeeId(actor);
    if (!actor.permissions.has("employee:view:self")) {
        throw new ForbiddenError("You cannot submit profile change requests.");
    }
    const employee = await findEmployeeById(employeeId);
    if (!employee) throw new NotFoundError("Employee record not found.");

    const requestedChanges = pickChanges(input.requestedChanges as Record<string, string | null | undefined>);
    try {
        const row = await insertProfileChangeRequest({
            employeeId,
            status: "PENDING",
            requestedChanges,
            note: input.note,
        });
        await writeAuditLog({
            actorUserId: actor.userId,
            action: "PROFILE_CHANGE_REQUESTED",
            entityType: "profile_change_request",
            entityId: row.id,
            after: { employeeId, requestedChanges, note: input.note },
        });
        const [view] = (await listProfileChangeRequests({ employeeId, offset: 0, limit: 1 })).items.filter(
            (item) => item.id === row.id,
        );
        return toView(
            view ?? {
                ...row,
                employeeCode: employee.employeeCode,
                employeeFirstName: employee.firstName,
                employeeLastName: employee.lastName,
                requestedChanges,
            },
        );
    } catch (error) {
        if (isUniqueViolation(error)) {
            throw new ConflictError("You already have a pending profile change request. Cancel it first.");
        }
        throw error;
    }
}

export async function cancelProfileChangeRequest({ actor, requestId }: { actor: Actor; requestId: string }) {
    const employeeId = requireEmployeeId(actor);
    return db.transaction(async (tx) => {
        const request = await findProfileChangeRequestByIdForUpdate(requestId, tx);
        if (!request) throw new NotFoundError("Request not found.");
        if (request.employeeId !== employeeId) {
            throw new ForbiddenError("You can only cancel your own requests.");
        }
        if (request.status !== "PENDING") {
            throw new ConflictError("Only pending requests can be cancelled.");
        }
        const updated = await updateProfileChangeRequestRow(requestId, { status: "CANCELLED" }, tx);
        if (!updated) throw new NotFoundError("Request not found.");
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "PROFILE_CHANGE_CANCELLED",
                entityType: "profile_change_request",
                entityId: requestId,
                before: { status: "PENDING" },
                after: { status: "CANCELLED" },
            },
            tx,
        );
        return { requestId, status: updated.status as ProfileChangeStatus };
    });
}

export async function approveProfileChangeRequest({ actor, input }: { actor: Actor; input: DecideData }) {
    if (!canReview(actor)) throw new ForbiddenError("Only HR can approve profile change requests.");

    return db.transaction(async (tx) => {
        const request = await findProfileChangeRequestByIdForUpdate(input.requestId, tx);
        if (!request) throw new NotFoundError("Request not found.");
        if (request.status !== "PENDING") throw new ConflictError("This request is no longer pending.");

        const employee = await findEmployeeByIdForUpdate(request.employeeId, tx);
        if (!employee) throw new NotFoundError("Employee record not found.");

        if (actor.employeeId && actor.employeeId === request.employeeId) {
            throw new ForbiddenError("You cannot approve your own profile change request.");
        }

        const changes = pickChanges(request.requestedChanges);
        const updatedEmployee = await updateEmployeeRow(request.employeeId, changes, tx);
        if (!updatedEmployee) throw new NotFoundError("Employee record not found.");

        const updated = await updateProfileChangeRequestRow(
            input.requestId,
            {
                status: "APPROVED",
                decisionNote: input.decisionNote,
                reviewedByUserId: actor.userId,
                reviewedAt: new Date(),
            },
            tx,
        );
        if (!updated) throw new NotFoundError("Request not found.");

        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "PROFILE_CHANGE_APPROVED",
                entityType: "profile_change_request",
                entityId: input.requestId,
                before: { status: "PENDING" },
                after: { status: "APPROVED", applied: changes, decisionNote: input.decisionNote },
            },
            tx,
        );
        return { requestId: updated.id, status: updated.status as ProfileChangeStatus };
    });
}

export async function rejectProfileChangeRequest({ actor, input }: { actor: Actor; input: DecideData }) {
    if (!canReview(actor)) throw new ForbiddenError("Only HR can reject profile change requests.");

    return db.transaction(async (tx) => {
        const request = await findProfileChangeRequestByIdForUpdate(input.requestId, tx);
        if (!request) throw new NotFoundError("Request not found.");
        if (request.status !== "PENDING") throw new ConflictError("This request is no longer pending.");

        if (actor.employeeId && actor.employeeId === request.employeeId) {
            throw new ForbiddenError("You cannot reject your own profile change request.");
        }

        const updated = await updateProfileChangeRequestRow(
            input.requestId,
            {
                status: "REJECTED",
                decisionNote: input.decisionNote,
                reviewedByUserId: actor.userId,
                reviewedAt: new Date(),
            },
            tx,
        );
        if (!updated) throw new NotFoundError("Request not found.");

        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "PROFILE_CHANGE_REJECTED",
                entityType: "profile_change_request",
                entityId: input.requestId,
                before: { status: "PENDING" },
                after: { status: "REJECTED", decisionNote: input.decisionNote },
            },
            tx,
        );
        return { requestId: updated.id, status: updated.status as ProfileChangeStatus };
    });
}
