import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { employeesTable } from "./employees";
import { timesheetPeriodStatusEnum, timesheetStatusEnum } from "./enums";
import { id, timestamps } from "./shared";

/** An open or closed reporting window employees log time against. */
export const timesheetPeriodsTable = pgTable(
    "timesheet_periods",
    {
        id,
        /** Auto label, e.g. "1 WEEK Dec#26". */
        label: text().notNull(),
        startDate: date({ mode: "string" }).notNull(),
        endDate: date({ mode: "string" }).notNull(),
        status: timesheetPeriodStatusEnum().notNull().default("OPEN"),
        ...timestamps,
    },
    (table) => [
        unique("timesheet_periods_dates_unique").on(table.startDate, table.endDate),
        check("timesheet_periods_end_after_start", sql`${table.endDate} >= ${table.startDate}`),
        index("timesheet_periods_status_idx").on(table.status),
    ],
);

/** Project (activity) an employee charges daily progress to. Table name kept as timesheet_groups. */
export const timesheetGroupsTable = pgTable(
    "timesheet_groups",
    {
        id,
        name: text().notNull(),
        isActive: boolean().notNull().default(true),
        ...timestamps,
    },
    (table) => [index("timesheet_groups_active_idx").on(table.isActive)],
);

/** One timesheet per employee per period. Created lazily on first entry. */
export const timesheetsTable = pgTable(
    "timesheets",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        periodId: uuid()
            .notNull()
            .references(() => timesheetPeriodsTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        status: timesheetStatusEnum().notNull().default("DRAFT"),
        submittedAt: timestamp({ withTimezone: true }),
        totalMinutes: integer().notNull().default(0),
        ...timestamps,
    },
    (table) => [
        unique("timesheets_employee_period_unique").on(table.employeeId, table.periodId),
        check("timesheets_total_minutes_not_negative", sql`${table.totalMinutes} >= 0`),
        index("timesheets_employee_idx").on(table.employeeId, table.periodId),
        index("timesheets_status_idx").on(table.status),
    ],
);

/** A single daily progress line on a timesheet. work_minutes is the source of truth. */
export const timesheetEntriesTable = pgTable(
    "timesheet_entries",
    {
        id,
        timesheetId: uuid()
            .notNull()
            .references(() => timesheetsTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        actualDate: date({ mode: "string" }).notNull(),
        groupId: uuid()
            .notNull()
            .references(() => timesheetGroupsTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        invoicable: boolean().notNull().default(false),
        itemVal: text(),
        /** 24h clock "HH:mm". */
        fromTime: text().notNull(),
        toTime: text().notNull(),
        workMinutes: integer().notNull(),
        remarks: text(),
        ...timestamps,
    },
    (table) => [
        check("timesheet_entries_work_minutes_positive", sql`${table.workMinutes} > 0`),
        check("timesheet_entries_from_time_format", sql`${table.fromTime} ~ '^\\d{2}:\\d{2}$'`),
        check("timesheet_entries_to_time_format", sql`${table.toTime} ~ '^\\d{2}:\\d{2}$'`),
        index("timesheet_entries_timesheet_idx").on(table.timesheetId),
        index("timesheet_entries_actual_date_idx").on(table.actualDate),
    ],
);
