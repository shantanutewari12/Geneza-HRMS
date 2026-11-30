import { relations, sql } from "drizzle-orm";
import {
    boolean,
    check,
    index,
    integer,
    pgTable,
    text,
    timestamp,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";
import { userRoleEnum } from "./enums";
import { id, timestamps } from "./shared";

export const usersTable = pgTable(
    "users",
    {
        id,
        /** Always stored lowercase (enforced by a check constraint) so uniqueness is case-insensitive. */
        email: text().notNull(),
        name: text().notNull(),
        passwordHash: text().notNull(),
        isActive: boolean().notNull().default(true),
        /** Set for temporary passwords: the user can do nothing but change it. */
        mustChangePassword: boolean().notNull().default(false),
        /** Bumped on deactivation and password change; JWTs carrying an older value are rejected. */
        tokenVersion: integer().notNull().default(0),
        failedLoginAttempts: integer().notNull().default(0),
        lockedUntil: timestamp({ withTimezone: true }),
        lastLoginAt: timestamp({ withTimezone: true }),
        passwordChangedAt: timestamp({ withTimezone: true }),
        ...timestamps,
    },
    (table) => [
        uniqueIndex("users_email_unique").on(table.email),
        check("users_email_lowercase", sql`${table.email} = lower(${table.email})`),
        check("users_failed_login_attempts_non_negative", sql`${table.failedLoginAttempts} >= 0`),
    ],
);

export const userRolesTable = pgTable(
    "user_roles",
    {
        id,
        userId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        role: userRoleEnum().notNull(),
        assignedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        assignedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
        unique("user_roles_user_role_unique").on(table.userId, table.role),
        index("user_roles_user_id_idx").on(table.userId),
    ],
);

export const usersRelations = relations(usersTable, ({ many }) => ({
    roles: many(userRolesTable, { relationName: "userRoles" }),
}));

export const userRolesRelations = relations(userRolesTable, ({ one }) => ({
    user: one(usersTable, { fields: [userRolesTable.userId], references: [usersTable.id], relationName: "userRoles" }),
    assignedBy: one(usersTable, { fields: [userRolesTable.assignedByUserId], references: [usersTable.id] }),
}));
