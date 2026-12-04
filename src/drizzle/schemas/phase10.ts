import { sql } from "drizzle-orm";
import {
    boolean,
    check,
    date,
    index,
    integer,
    pgTable,
    text,
    timestamp,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";
import { employeesTable } from "./employees";
import {
    assetCategoryEnum,
    assetStatusEnum,
    goalStatusEnum,
    helpdeskCategoryEnum,
    helpdeskPriorityEnum,
    helpdeskStatusEnum,
    offboardingCaseStatusEnum,
    performanceCycleStatusEnum,
    performanceReviewStatusEnum,
} from "./enums";
import { id, timestamps } from "./shared";
import { usersTable } from "./users";

// ---------------------------------------------------------------- helpdesk

export const helpdeskTicketsTable = pgTable(
    "helpdesk_tickets",
    {
        id,
        requesterEmployeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        category: helpdeskCategoryEnum().notNull(),
        title: text().notNull(),
        description: text().notNull(),
        priority: helpdeskPriorityEnum().notNull().default("MEDIUM"),
        status: helpdeskStatusEnum().notNull().default("OPEN"),
        assigneeUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        resolvedAt: timestamp({ withTimezone: true }),
        resolutionNote: text(),
        createdByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        ...timestamps,
    },
    (table) => [
        index("helpdesk_tickets_requester_idx").on(table.requesterEmployeeId),
        index("helpdesk_tickets_status_idx").on(table.status),
        index("helpdesk_tickets_assignee_idx").on(table.assigneeUserId),
    ],
);

export const helpdeskCommentsTable = pgTable(
    "helpdesk_comments",
    {
        id,
        ticketId: uuid()
            .notNull()
            .references(() => helpdeskTicketsTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        authorUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        body: text().notNull(),
        isInternal: boolean().notNull().default(false),
        ...timestamps,
    },
    (table) => [index("helpdesk_comments_ticket_idx").on(table.ticketId)],
);

// ---------------------------------------------------------------- assets

export const assetsTable = pgTable(
    "assets",
    {
        id,
        assetTag: text().notNull(),
        name: text().notNull(),
        category: assetCategoryEnum().notNull().default("OTHER"),
        serialNumber: text(),
        status: assetStatusEnum().notNull().default("AVAILABLE"),
        notes: text(),
        ...timestamps,
    },
    (table) => [
        unique("assets_asset_tag_unique").on(table.assetTag),
        index("assets_status_idx").on(table.status),
        index("assets_category_idx").on(table.category),
    ],
);

export const assetAssignmentsTable = pgTable(
    "asset_assignments",
    {
        id,
        assetId: uuid()
            .notNull()
            .references(() => assetsTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        assignedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
        assignedByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        returnedAt: timestamp({ withTimezone: true }),
        returnedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        conditionNote: text(),
        ...timestamps,
    },
    (table) => [
        index("asset_assignments_asset_idx").on(table.assetId),
        index("asset_assignments_employee_idx").on(table.employeeId),
        uniqueIndex("asset_assignments_one_open_per_asset")
            .on(table.assetId)
            .where(sql`${table.returnedAt} is null`),
    ],
);

// ---------------------------------------------------------------- performance

export const performanceCyclesTable = pgTable(
    "performance_cycles",
    {
        id,
        label: text().notNull(),
        year: integer().notNull(),
        quarter: integer().notNull(),
        status: performanceCycleStatusEnum().notNull().default("OPEN"),
        ...timestamps,
    },
    (table) => [
        unique("performance_cycles_year_quarter_unique").on(table.year, table.quarter),
        check("performance_cycles_quarter_range", sql`${table.quarter} between 1 and 4`),
        index("performance_cycles_status_idx").on(table.status),
    ],
);

export const goalsTable = pgTable(
    "goals",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        cycleId: uuid()
            .notNull()
            .references(() => performanceCyclesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        title: text().notNull(),
        description: text(),
        progress: integer().notNull().default(0),
        status: goalStatusEnum().notNull().default("NOT_STARTED"),
        createdByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        ...timestamps,
    },
    (table) => [
        check("goals_progress_range", sql`${table.progress} between 0 and 100`),
        index("goals_employee_idx").on(table.employeeId),
        index("goals_cycle_idx").on(table.cycleId),
    ],
);

export const performanceReviewsTable = pgTable(
    "performance_reviews",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        cycleId: uuid()
            .notNull()
            .references(() => performanceCyclesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        selfReview: text(),
        managerFeedback: text(),
        managerEmployeeId: uuid().references(() => employeesTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        status: performanceReviewStatusEnum().notNull().default("DRAFT"),
        submittedAt: timestamp({ withTimezone: true }),
        completedAt: timestamp({ withTimezone: true }),
        ...timestamps,
    },
    (table) => [
        unique("performance_reviews_employee_cycle_unique").on(table.employeeId, table.cycleId),
        index("performance_reviews_cycle_idx").on(table.cycleId),
        index("performance_reviews_status_idx").on(table.status),
    ],
);

// ---------------------------------------------------------------- offboarding

export const offboardingCasesTable = pgTable(
    "offboarding_cases",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        lastWorkingDate: date().notNull(),
        reason: text(),
        status: offboardingCaseStatusEnum().notNull().default("IN_PROGRESS"),
        initiatedByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        completedAt: timestamp({ withTimezone: true }),
        ...timestamps,
    },
    (table) => [
        index("offboarding_cases_employee_idx").on(table.employeeId),
        index("offboarding_cases_status_idx").on(table.status),
        uniqueIndex("offboarding_cases_one_open_per_employee")
            .on(table.employeeId)
            .where(sql`${table.status} = 'IN_PROGRESS'`),
    ],
);

export const offboardingTasksTable = pgTable(
    "offboarding_tasks",
    {
        id,
        caseId: uuid()
            .notNull()
            .references(() => offboardingCasesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        title: text().notNull(),
        sortOrder: integer().notNull().default(0),
        isDone: boolean().notNull().default(false),
        doneAt: timestamp({ withTimezone: true }),
        doneByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        ...timestamps,
    },
    (table) => [index("offboarding_tasks_case_idx").on(table.caseId)],
);
