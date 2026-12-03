import { relations } from "drizzle-orm";
import { bigint, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { id } from "./shared";
import { usersTable } from "./users";

export type AuditContext = { ip?: string; userAgent?: string; reason?: string; [key: string]: unknown };

/**
 * Append-only audit trail. A database trigger (see the `audit_log_append_only` migration) rejects UPDATE and
 * DELETE, so history cannot be rewritten through the application. Users are deactivated, never deleted, hence
 * the RESTRICT on the actor foreign key.
 */
export const auditLogsTable = pgTable(
    "audit_logs",
    {
        id,
        /** Null for events with no authenticated actor (e.g. a lockout triggered by failed logins). */
        actorUserId: uuid().references(() => usersTable.id, { onDelete: "restrict" }),
        action: text().notNull(),
        entityType: text().notNull(),
        entityId: text(),
        before: jsonb().$type<Record<string, unknown>>(),
        after: jsonb().$type<Record<string, unknown>>(),
        context: jsonb().$type<AuditContext>(),
        createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
        /** Strictly increasing insertion order: timestamps can tie (same transaction, coarse clocks), this cannot. */
        seq: bigint({ mode: "number" }).generatedAlwaysAsIdentity().notNull(),
    },
    (table) => [
        index("audit_logs_entity_idx").on(table.entityType, table.entityId),
        index("audit_logs_actor_created_idx").on(table.actorUserId, table.createdAt),
        index("audit_logs_created_at_idx").on(table.createdAt),
        index("audit_logs_action_idx").on(table.action),
    ],
);

export const auditLogsRelations = relations(auditLogsTable, ({ one }) => ({
    actor: one(usersTable, { fields: [auditLogsTable.actorUserId], references: [usersTable.id] }),
}));
