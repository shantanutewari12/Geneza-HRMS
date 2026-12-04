import "server-only";
import type {
    addCommentSchema,
    assignTicketSchema,
    createTicketSchema,
    listManageTicketsSchema,
    listMyTicketsSchema,
    updateTicketStatusSchema,
} from "@/features/helpdesk/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import {
    countActiveHelpdeskTickets,
    findHelpdeskTicketById,
    findHelpdeskTicketRecord,
    insertHelpdeskComment,
    insertHelpdeskTicket,
    listHelpdeskComments,
    listHelpdeskTickets,
    updateHelpdeskTicketRow,
} from "@/server/database/data-store/helpdesk";
import type { z } from "zod";

type CreateData = z.output<typeof createTicketSchema>;
type ListMyInput = z.output<typeof listMyTicketsSchema>;
type ListManageInput = z.output<typeof listManageTicketsSchema>;
type AddCommentData = z.output<typeof addCommentSchema>;
type AssignData = z.output<typeof assignTicketSchema>;
type StatusData = z.output<typeof updateTicketStatusSchema>;

function requireEmployeeId(actor: Actor) {
    if (!actor.employeeId) throw new ForbiddenError("An employee profile is required for helpdesk.");
    return actor.employeeId;
}

function canManage(actor: Actor) {
    return actor.permissions.has("helpdesk:manage");
}

function canCreate(actor: Actor) {
    return actor.permissions.has("helpdesk:create") || canManage(actor);
}

function assertCanViewTicket(actor: Actor, ticket: { requesterEmployeeId: string }) {
    if (canManage(actor)) return;
    if (actor.employeeId && ticket.requesterEmployeeId === actor.employeeId) return;
    throw new ForbiddenError("You cannot view this ticket.");
}

function toTicketView(row: Awaited<ReturnType<typeof findHelpdeskTicketById>>) {
    if (!row) return null;
    return {
        id: row.id,
        requesterEmployeeId: row.requesterEmployeeId,
        requesterName: row.requesterName,
        category: row.category,
        title: row.title,
        description: row.description,
        priority: row.priority,
        status: row.status,
        assigneeUserId: row.assigneeUserId,
        assigneeName: row.assigneeName,
        resolvedAt: row.resolvedAt?.toISOString() ?? null,
        resolutionNote: row.resolutionNote,
        createdByUserId: row.createdByUserId,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}

export async function createHelpdeskTicket({ actor, input }: { actor: Actor; input: CreateData }) {
    if (!canCreate(actor)) throw new ForbiddenError("You cannot create helpdesk tickets.");
    const employeeId = requireEmployeeId(actor);

    const row = await insertHelpdeskTicket({
        requesterEmployeeId: employeeId,
        category: input.category,
        title: input.title,
        description: input.description,
        priority: input.priority,
        status: "OPEN",
        createdByUserId: actor.userId,
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "HELPDESK_TICKET_CREATED",
        entityType: "helpdesk_ticket",
        entityId: row.id,
        after: { category: row.category, title: row.title, priority: row.priority, status: row.status },
    });

    const view = await findHelpdeskTicketById(row.id);
    return toTicketView(view)!;
}

export async function listMyHelpdeskTickets({ actor, filter }: { actor: Actor; filter: ListMyInput }) {
    if (!canCreate(actor)) throw new ForbiddenError("You cannot view helpdesk tickets.");
    const employeeId = requireEmployeeId(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listHelpdeskTickets({
        requesterEmployeeId: employeeId,
        status: filter.status,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map((item) => toTicketView(item)!),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function listManageHelpdeskTickets({ actor, filter }: { actor: Actor; filter: ListManageInput }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage helpdesk tickets.");
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listHelpdeskTickets({
        status: filter.status,
        category: filter.category,
        priority: filter.priority,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map((item) => toTicketView(item)!),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function getHelpdeskTicket({ actor, ticketId }: { actor: Actor; ticketId: string }) {
    if (!canCreate(actor) && !canManage(actor)) throw new ForbiddenError("You cannot view helpdesk tickets.");
    const ticket = await findHelpdeskTicketById(ticketId);
    if (!ticket) throw new NotFoundError("Ticket not found.");
    assertCanViewTicket(actor, ticket);

    const comments = await listHelpdeskComments(ticketId, { includeInternal: canManage(actor) });
    return {
        ticket: toTicketView(ticket)!,
        comments: comments.map((comment) => ({
            id: comment.id,
            authorUserId: comment.authorUserId,
            authorName: comment.authorName,
            body: comment.body,
            isInternal: comment.isInternal,
            createdAt: comment.createdAt.toISOString(),
        })),
        canManage: canManage(actor),
        isOwner: actor.employeeId === ticket.requesterEmployeeId,
    };
}

export async function addHelpdeskComment({ actor, input }: { actor: Actor; input: AddCommentData }) {
    if (!canCreate(actor) && !canManage(actor)) throw new ForbiddenError("You cannot comment on tickets.");
    const ticket = await findHelpdeskTicketRecord(input.ticketId);
    if (!ticket) throw new NotFoundError("Ticket not found.");
    assertCanViewTicket(actor, ticket);

    const isInternal = Boolean(input.isInternal);
    if (isInternal && !canManage(actor)) {
        throw new ForbiddenError("Only helpdesk staff can add internal notes.");
    }
    if (!canManage(actor) && ticket.status === "CANCELLED") {
        throw new ConflictError("This ticket is cancelled.");
    }

    const comment = await insertHelpdeskComment({
        ticketId: ticket.id,
        authorUserId: actor.userId,
        body: input.body,
        isInternal,
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "HELPDESK_COMMENT_ADDED",
        entityType: "helpdesk_ticket",
        entityId: ticket.id,
        after: { commentId: comment.id, isInternal },
    });

    return {
        id: comment.id,
        authorUserId: comment.authorUserId,
        authorName: actor.name,
        body: comment.body,
        isInternal: comment.isInternal,
        createdAt: comment.createdAt.toISOString(),
    };
}

export async function assignHelpdeskTicket({ actor, input }: { actor: Actor; input: AssignData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot assign tickets.");
    const ticket = await findHelpdeskTicketRecord(input.ticketId);
    if (!ticket) throw new NotFoundError("Ticket not found.");

    const assigneeUserId = input.assignToSelf
        ? actor.userId
        : input.assigneeUserId === undefined
          ? actor.userId
          : input.assigneeUserId;

    const updated = await updateHelpdeskTicketRow(ticket.id, {
        assigneeUserId,
        status: ticket.status === "OPEN" && assigneeUserId ? "IN_PROGRESS" : ticket.status,
    });
    if (!updated) throw new NotFoundError("Ticket not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "HELPDESK_TICKET_ASSIGNED",
        entityType: "helpdesk_ticket",
        entityId: ticket.id,
        before: { assigneeUserId: ticket.assigneeUserId, status: ticket.status },
        after: { assigneeUserId: updated.assigneeUserId, status: updated.status },
    });

    return toTicketView(await findHelpdeskTicketById(ticket.id))!;
}

export async function updateHelpdeskTicketStatus({ actor, input }: { actor: Actor; input: StatusData }) {
    const ticket = await findHelpdeskTicketRecord(input.ticketId);
    if (!ticket) throw new NotFoundError("Ticket not found.");

    if (input.status === "CANCELLED") {
        if (!canManage(actor) && ticket.requesterEmployeeId !== actor.employeeId) {
            throw new ForbiddenError("You cannot cancel this ticket.");
        }
        if (!canManage(actor) && ticket.status !== "OPEN") {
            throw new ConflictError("You can only cancel an open ticket.");
        }
    } else if (!canManage(actor)) {
        throw new ForbiddenError("You cannot change this ticket's status.");
    }

    const resolving = input.status === "RESOLVED" || input.status === "CLOSED";
    if (resolving && !input.resolutionNote && !ticket.resolutionNote) {
        throw new ConflictError("Add a resolution note before resolving or closing.");
    }

    const updated = await updateHelpdeskTicketRow(ticket.id, {
        status: input.status,
        resolutionNote: input.resolutionNote ?? ticket.resolutionNote,
        resolvedAt: resolving ? (ticket.resolvedAt ?? new Date()) : input.status === "OPEN" ? null : ticket.resolvedAt,
    });
    if (!updated) throw new NotFoundError("Ticket not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: resolving ? "HELPDESK_TICKET_RESOLVED" : "HELPDESK_TICKET_UPDATED",
        entityType: "helpdesk_ticket",
        entityId: ticket.id,
        before: { status: ticket.status },
        after: { status: updated.status, resolutionNote: updated.resolutionNote },
    });

    return toTicketView(await findHelpdeskTicketById(ticket.id))!;
}

export async function cancelHelpdeskTicket({ actor, ticketId }: { actor: Actor; ticketId: string }) {
    return updateHelpdeskTicketStatus({
        actor,
        input: { ticketId, status: "CANCELLED", resolutionNote: null },
    });
}

export async function getHelpdeskDashboardCounts({ actor }: { actor: Actor }) {
    const openMine =
        actor.employeeId && canCreate(actor)
            ? await countActiveHelpdeskTickets({ requesterEmployeeId: actor.employeeId })
            : 0;
    const openAll = canManage(actor) ? await countActiveHelpdeskTickets() : 0;
    return { openMine, openAll };
}
