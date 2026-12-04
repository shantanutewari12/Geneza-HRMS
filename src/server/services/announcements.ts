import "server-only";
import { ANNOUNCEMENT_SCOPE_LABELS, type AnnouncementScope } from "@/features/announcements/constants";
import type {
    createAnnouncementSchema,
    listAnnouncementsSchema,
    updateAnnouncementSchema,
} from "@/features/announcements/schemas";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { findEmployeeById } from "@/server/database/data-store/employees";
import {
    countUnreadAnnouncements,
    findAnnouncementById,
    insertAnnouncement,
    listVisibleAnnouncements,
    markAnnouncementRead,
    updateAnnouncementRow,
} from "@/server/database/data-store/self-service";
import type { z } from "zod";

type ListInput = z.output<typeof listAnnouncementsSchema>;
type CreateData = z.output<typeof createAnnouncementSchema>;
type UpdateData = z.output<typeof updateAnnouncementSchema>;

export type AnnouncementView = {
    id: string;
    title: string;
    body: string;
    scope: AnnouncementScope;
    scopeLabel: string;
    departmentId: string | null;
    departmentName: string | null;
    publishedAt: string;
    createdByName: string | null;
    isActive: boolean;
    isRead: boolean;
};

async function actorDepartmentId(actor: Actor): Promise<string | null> {
    if (!actor.employeeId) return null;
    const employee = await findEmployeeById(actor.employeeId);
    return employee?.departmentId ?? null;
}

function toView(row: {
    id: string;
    title: string;
    body: string;
    scope: AnnouncementScope;
    departmentId: string | null;
    departmentName: string | null;
    publishedAt: Date;
    createdByName: string | null;
    isActive: boolean;
    isRead: boolean;
}): AnnouncementView {
    return {
        id: row.id,
        title: row.title,
        body: row.body,
        scope: row.scope,
        scopeLabel: ANNOUNCEMENT_SCOPE_LABELS[row.scope],
        departmentId: row.departmentId,
        departmentName: row.departmentName,
        publishedAt: row.publishedAt.toISOString(),
        createdByName: row.createdByName,
        isActive: row.isActive,
        isRead: row.isRead,
    };
}

export async function listAnnouncements({ actor, filter }: { actor: Actor; filter: ListInput }) {
    if (!actor.permissions.has("announcement:view") && !actor.permissions.has("announcement:manage")) {
        throw new ForbiddenError("You cannot view announcements.");
    }
    const { page, pageSize, offset } = normalizePagination(filter);
    const manageAll = actor.permissions.has("announcement:manage");
    const departmentId = await actorDepartmentId(actor);
    const { items, total } = await listVisibleAnnouncements({
        departmentId,
        includeInactive: Boolean(filter.includeInactive) && manageAll,
        userId: actor.userId,
        manageAll,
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

export async function getAnnouncementUnreadCount({ actor }: { actor: Actor }) {
    if (!actor.permissions.has("announcement:view")) return { unread: 0 };
    const departmentId = await actorDepartmentId(actor);
    const unread = await countUnreadAnnouncements({ userId: actor.userId, departmentId });
    return { unread };
}

export async function openAnnouncement({ actor, announcementId }: { actor: Actor; announcementId: string }) {
    if (!actor.permissions.has("announcement:view") && !actor.permissions.has("announcement:manage")) {
        throw new ForbiddenError("You cannot view announcements.");
    }
    const row = await findAnnouncementById(announcementId);
    if (!row || (!row.isActive && !actor.permissions.has("announcement:manage"))) {
        throw new NotFoundError("Announcement not found.");
    }

    const departmentId = await actorDepartmentId(actor);
    const visible =
        row.scope === "COMPANY" ||
        (row.scope === "DEPARTMENT" && row.departmentId === departmentId) ||
        actor.permissions.has("announcement:manage");
    if (!visible) throw new ForbiddenError("You cannot view this announcement.");

    await markAnnouncementRead(announcementId, actor.userId);
    return {
        id: row.id,
        title: row.title,
        body: row.body,
        scope: row.scope,
        scopeLabel: ANNOUNCEMENT_SCOPE_LABELS[row.scope],
        departmentId: row.departmentId,
        departmentName: null as string | null,
        publishedAt: row.publishedAt.toISOString(),
        createdByName: null as string | null,
        isActive: row.isActive,
        isRead: true,
    } satisfies AnnouncementView;
}

export async function createAnnouncement({ actor, input }: { actor: Actor; input: CreateData }) {
    if (!actor.permissions.has("announcement:manage")) {
        throw new ForbiddenError("Only HR can create announcements.");
    }
    const row = await insertAnnouncement({
        title: input.title,
        body: input.body,
        scope: input.scope,
        departmentId: input.departmentId,
        createdByUserId: actor.userId,
        isActive: true,
        publishedAt: new Date(),
    });
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "ANNOUNCEMENT_CREATED",
        entityType: "announcement",
        entityId: row.id,
        after: {
            title: row.title,
            scope: row.scope,
            departmentId: row.departmentId,
            isActive: row.isActive,
        },
    });
    return toView({
        ...row,
        departmentName: null,
        createdByName: actor.name,
        isRead: true,
    });
}

export async function updateAnnouncement({ actor, input }: { actor: Actor; input: UpdateData }) {
    if (!actor.permissions.has("announcement:manage")) {
        throw new ForbiddenError("Only HR can update announcements.");
    }
    const existing = await findAnnouncementById(input.announcementId);
    if (!existing) throw new NotFoundError("Announcement not found.");

    const updated = await updateAnnouncementRow(input.announcementId, {
        title: input.title,
        body: input.body,
        isActive: input.isActive,
    });
    if (!updated) throw new NotFoundError("Announcement not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "ANNOUNCEMENT_UPDATED",
        entityType: "announcement",
        entityId: updated.id,
        before: { title: existing.title, body: existing.body, isActive: existing.isActive },
        after: { title: updated.title, body: updated.body, isActive: updated.isActive },
    });
    return toView({
        ...updated,
        departmentName: null,
        createdByName: null,
        isRead: true,
    });
}
