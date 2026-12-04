import { sql } from "drizzle-orm";
import {
    boolean,
    check,
    date,
    index,
    integer,
    jsonb,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";
import { departmentsTable } from "./departments";
import { employeesTable } from "./employees";
import { announcementScopeEnum, companyEventScopeEnum, documentCategoryEnum, profileChangeStatusEnum } from "./enums";
import { id, timestamps } from "./shared";
import { usersTable } from "./users";

export const employeeDocumentsTable = pgTable(
    "employee_documents",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        category: documentCategoryEnum().notNull().default("OTHER"),
        title: text().notNull(),
        fileKey: text().notNull(),
        fileName: text().notNull(),
        fileSize: integer().notNull(),
        contentType: text().notNull(),
        uploadedByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        notes: text(),
        ...timestamps,
    },
    (table) => [
        check("employee_documents_file_size_positive", sql`${table.fileSize} > 0`),
        index("employee_documents_employee_idx").on(table.employeeId),
        index("employee_documents_category_idx").on(table.category),
    ],
);

export const profileChangeRequestsTable = pgTable(
    "profile_change_requests",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        status: profileChangeStatusEnum().notNull().default("PENDING"),
        requestedChanges: jsonb().$type<Record<string, string | null>>().notNull(),
        note: text(),
        decisionNote: text(),
        reviewedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        reviewedAt: timestamp({ withTimezone: true }),
        ...timestamps,
    },
    (table) => [
        index("profile_change_requests_employee_idx").on(table.employeeId),
        index("profile_change_requests_status_idx").on(table.status),
        uniqueIndex("profile_change_requests_one_pending_per_employee")
            .on(table.employeeId)
            .where(sql`${table.status} = 'PENDING'`),
    ],
);

export const announcementsTable = pgTable(
    "announcements",
    {
        id,
        title: text().notNull(),
        body: text().notNull(),
        scope: announcementScopeEnum().notNull().default("COMPANY"),
        departmentId: uuid().references(() => departmentsTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        publishedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
        createdByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        isActive: boolean().notNull().default(true),
        ...timestamps,
    },
    (table) => [
        check(
            "announcements_department_scope",
            sql`(${table.scope} = 'COMPANY' and ${table.departmentId} is null)
            or (${table.scope} = 'DEPARTMENT' and ${table.departmentId} is not null)`,
        ),
        index("announcements_active_published_idx").on(table.isActive, table.publishedAt),
        index("announcements_department_idx").on(table.departmentId),
    ],
);

export const announcementReadsTable = pgTable(
    "announcement_reads",
    {
        announcementId: uuid()
            .notNull()
            .references(() => announcementsTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        userId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        readAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [primaryKey({ columns: [table.announcementId, table.userId], name: "announcement_reads_pkey" })],
);

export const companyEventsTable = pgTable(
    "company_events",
    {
        id,
        title: text().notNull(),
        description: text(),
        startDate: date({ mode: "string" }).notNull(),
        endDate: date({ mode: "string" }).notNull(),
        scope: companyEventScopeEnum().notNull().default("COMPANY"),
        departmentId: uuid().references(() => departmentsTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        createdByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        ...timestamps,
    },
    (table) => [
        check("company_events_date_order", sql`${table.endDate} >= ${table.startDate}`),
        check(
            "company_events_department_scope",
            sql`(${table.scope} = 'COMPANY' and ${table.departmentId} is null)
            or (${table.scope} = 'DEPARTMENT' and ${table.departmentId} is not null)`,
        ),
        index("company_events_date_idx").on(table.startDate, table.endDate),
        index("company_events_department_idx").on(table.departmentId),
    ],
);
