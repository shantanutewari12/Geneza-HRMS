import "server-only";
import { and, asc, count, desc, eq, type SQL } from "drizzle-orm";
import { employeesTable, helpdeskCommentsTable, helpdeskTicketsTable, usersTable } from "@/drizzle/schemas";
import type { HelpdeskCategory, HelpdeskPriority, HelpdeskStatus } from "@/features/helpdesk/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type HelpdeskTicketRecord = typeof helpdeskTicketsTable.$inferSelect;
export type NewHelpdeskTicket = typeof helpdeskTicketsTable.$inferInsert;
export type HelpdeskCommentRecord = typeof helpdeskCommentsTable.$inferSelect;
export type NewHelpdeskComment = typeof helpdeskCommentsTable.$inferInsert;

export type HelpdeskTicketListRow = {
    id: string;
    requesterEmployeeId: string;
    requesterName: string;
    category: HelpdeskCategory;
    title: string;
    description: string;
    priority: HelpdeskPriority;
    status: HelpdeskStatus;
    assigneeUserId: string | null;
    assigneeName: string | null;
    resolvedAt: Date | null;
    resolutionNote: string | null;
    createdByUserId: string;
    createdAt: Date;
    updatedAt: Date;
};

export type HelpdeskCommentRow = {
    id: string;
    ticketId: string;
    authorUserId: string;
    authorName: string | null;
    body: string;
    isInternal: boolean;
    createdAt: Date;
};

const ticketSelect = {
    id: helpdeskTicketsTable.id,
    requesterEmployeeId: helpdeskTicketsTable.requesterEmployeeId,
    requesterName: employeesTable.firstName,
    category: helpdeskTicketsTable.category,
    title: helpdeskTicketsTable.title,
    description: helpdeskTicketsTable.description,
    priority: helpdeskTicketsTable.priority,
    status: helpdeskTicketsTable.status,
    assigneeUserId: helpdeskTicketsTable.assigneeUserId,
    assigneeName: usersTable.name,
    resolvedAt: helpdeskTicketsTable.resolvedAt,
    resolutionNote: helpdeskTicketsTable.resolutionNote,
    createdByUserId: helpdeskTicketsTable.createdByUserId,
    createdAt: helpdeskTicketsTable.createdAt,
    updatedAt: helpdeskTicketsTable.updatedAt,
};

function ticketFilters(filter: {
    requesterEmployeeId?: string;
    status?: HelpdeskStatus;
    category?: HelpdeskCategory;
    priority?: HelpdeskPriority;
}): SQL | undefined {
    return and(
        filter.requesterEmployeeId
            ? eq(helpdeskTicketsTable.requesterEmployeeId, filter.requesterEmployeeId)
            : undefined,
        filter.status ? eq(helpdeskTicketsTable.status, filter.status) : undefined,
        filter.category ? eq(helpdeskTicketsTable.category, filter.category) : undefined,
        filter.priority ? eq(helpdeskTicketsTable.priority, filter.priority) : undefined,
    );
}

export async function insertHelpdeskTicket(values: NewHelpdeskTicket, executor: Executor = db) {
    const [row] = await executor.insert(helpdeskTicketsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the helpdesk ticket.");
    return row;
}

export async function findHelpdeskTicketById(
    ticketId: string,
    executor: Executor = db,
): Promise<HelpdeskTicketListRow | null> {
    const [row] = await executor
        .select(ticketSelect)
        .from(helpdeskTicketsTable)
        .innerJoin(employeesTable, eq(helpdeskTicketsTable.requesterEmployeeId, employeesTable.id))
        .leftJoin(usersTable, eq(helpdeskTicketsTable.assigneeUserId, usersTable.id))
        .where(eq(helpdeskTicketsTable.id, ticketId));
    return row ?? null;
}

export async function findHelpdeskTicketRecord(ticketId: string, executor: Executor = db) {
    const [row] = await executor.select().from(helpdeskTicketsTable).where(eq(helpdeskTicketsTable.id, ticketId));
    return row ?? null;
}

export async function listHelpdeskTickets(
    filter: {
        requesterEmployeeId?: string;
        status?: HelpdeskStatus;
        category?: HelpdeskCategory;
        priority?: HelpdeskPriority;
        offset: number;
        limit: number;
    },
    executor: Executor = db,
) {
    const where = ticketFilters(filter);
    const [items, [{ total } = { total: 0 }]] = await Promise.all([
        executor
            .select(ticketSelect)
            .from(helpdeskTicketsTable)
            .innerJoin(employeesTable, eq(helpdeskTicketsTable.requesterEmployeeId, employeesTable.id))
            .leftJoin(usersTable, eq(helpdeskTicketsTable.assigneeUserId, usersTable.id))
            .where(where)
            .orderBy(desc(helpdeskTicketsTable.createdAt))
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ total: count() }).from(helpdeskTicketsTable).where(where),
    ]);
    return { items, total };
}

export async function countOpenHelpdeskTickets(filter: { requesterEmployeeId?: string } = {}, executor: Executor = db) {
    const where = and(
        filter.requesterEmployeeId
            ? eq(helpdeskTicketsTable.requesterEmployeeId, filter.requesterEmployeeId)
            : undefined,
        eq(helpdeskTicketsTable.status, "OPEN"),
    );
    const [{ total } = { total: 0 }] = await executor
        .select({ total: count() })
        .from(helpdeskTicketsTable)
        .where(where);
    return total;
}

export async function countActiveHelpdeskTickets(
    filter: { requesterEmployeeId?: string } = {},
    executor: Executor = db,
) {
    const statuses: HelpdeskStatus[] = ["OPEN", "IN_PROGRESS"];
    const rows = await executor
        .select({ status: helpdeskTicketsTable.status })
        .from(helpdeskTicketsTable)
        .where(
            and(
                filter.requesterEmployeeId
                    ? eq(helpdeskTicketsTable.requesterEmployeeId, filter.requesterEmployeeId)
                    : undefined,
            ),
        );
    return rows.filter((row) => statuses.includes(row.status)).length;
}

export async function updateHelpdeskTicketRow(
    ticketId: string,
    values: Partial<
        Pick<
            HelpdeskTicketRecord,
            "status" | "assigneeUserId" | "resolvedAt" | "resolutionNote" | "priority" | "title" | "description"
        >
    >,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(helpdeskTicketsTable)
        .set(values)
        .where(eq(helpdeskTicketsTable.id, ticketId))
        .returning();
    return row ?? null;
}

export async function insertHelpdeskComment(values: NewHelpdeskComment, executor: Executor = db) {
    const [row] = await executor.insert(helpdeskCommentsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the helpdesk comment.");
    return row;
}

export async function listHelpdeskComments(
    ticketId: string,
    options: { includeInternal: boolean },
    executor: Executor = db,
): Promise<HelpdeskCommentRow[]> {
    return executor
        .select({
            id: helpdeskCommentsTable.id,
            ticketId: helpdeskCommentsTable.ticketId,
            authorUserId: helpdeskCommentsTable.authorUserId,
            authorName: usersTable.name,
            body: helpdeskCommentsTable.body,
            isInternal: helpdeskCommentsTable.isInternal,
            createdAt: helpdeskCommentsTable.createdAt,
        })
        .from(helpdeskCommentsTable)
        .leftJoin(usersTable, eq(helpdeskCommentsTable.authorUserId, usersTable.id))
        .where(
            and(
                eq(helpdeskCommentsTable.ticketId, ticketId),
                options.includeInternal ? undefined : eq(helpdeskCommentsTable.isInternal, false),
            ),
        )
        .orderBy(asc(helpdeskCommentsTable.createdAt));
}
