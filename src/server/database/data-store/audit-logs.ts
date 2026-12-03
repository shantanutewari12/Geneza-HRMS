import "server-only";
import { and, count, desc, eq, type SQL } from "drizzle-orm";
import { auditLogsTable, usersTable, type AuditContext } from "@/drizzle/schemas";
import type { AuditAction } from "@/features/audit/constants";
import { db, type Database, type Transaction } from "@/server/database/client";
import { redactSensitive } from "@/server/services/audit-utils";

type Executor = Database | Transaction;

export type AuditEntryInput = {
    actorUserId: string | null;
    action: AuditAction;
    entityType: string;
    entityId?: string | null;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    context?: AuditContext | null;
};

const redactRecord = (value: Record<string, unknown> | null | undefined) =>
    value ? (redactSensitive(value) as Record<string, unknown>) : null;

/**
 * Appends an audit record. Pass the surrounding transaction so the audit entry commits or rolls back together with
 * the change it describes. Values are redacted here as a last line of defence.
 */
export async function writeAuditLog(entry: AuditEntryInput, executor: Executor = db) {
    await executor.insert(auditLogsTable).values({
        actorUserId: entry.actorUserId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        before: redactRecord(entry.before),
        after: redactRecord(entry.after),
        context: redactRecord(entry.context) as AuditContext | null,
    });
}

export type AuditLogFilter = {
    offset: number;
    limit: number;
    action?: AuditAction;
    entityType?: string;
    entityId?: string;
    actorUserId?: string;
};

export async function listAuditLogs(filter: AuditLogFilter) {
    const conditions: SQL[] = [];
    if (filter.action) conditions.push(eq(auditLogsTable.action, filter.action));
    if (filter.entityType) conditions.push(eq(auditLogsTable.entityType, filter.entityType));
    if (filter.entityId) conditions.push(eq(auditLogsTable.entityId, filter.entityId));
    if (filter.actorUserId) conditions.push(eq(auditLogsTable.actorUserId, filter.actorUserId));
    const where = conditions.length ? and(...conditions) : undefined;

    const [items, [totals]] = await Promise.all([
        db
            .select({
                id: auditLogsTable.id,
                actorUserId: auditLogsTable.actorUserId,
                actorName: usersTable.name,
                actorEmail: usersTable.email,
                action: auditLogsTable.action,
                entityType: auditLogsTable.entityType,
                entityId: auditLogsTable.entityId,
                before: auditLogsTable.before,
                after: auditLogsTable.after,
                context: auditLogsTable.context,
                createdAt: auditLogsTable.createdAt,
            })
            .from(auditLogsTable)
            .leftJoin(usersTable, eq(usersTable.id, auditLogsTable.actorUserId))
            .where(where)
            .orderBy(desc(auditLogsTable.createdAt), desc(auditLogsTable.seq))
            .limit(filter.limit)
            .offset(filter.offset),
        db.select({ total: count() }).from(auditLogsTable).where(where),
    ]);

    return { items, total: totals?.total ?? 0 };
}
