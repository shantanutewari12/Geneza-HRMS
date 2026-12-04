import { sql } from "drizzle-orm";
import { check, index, integer, numeric, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { employeesTable } from "./employees";
import { payrollPeriodStatusEnum, payslipStatusEnum } from "./enums";
import { id, timestamps } from "./shared";
import { usersTable } from "./users";

const money = () => numeric({ precision: 12, scale: 2, mode: "number" });

/** A monthly payroll window. Unique per calendar year+month. */
export const payrollPeriodsTable = pgTable(
    "payroll_periods",
    {
        id,
        year: integer().notNull(),
        month: integer().notNull(),
        /** Auto label, e.g. "Dec 2026". */
        label: text().notNull(),
        status: payrollPeriodStatusEnum().notNull().default("OPEN"),
        ...timestamps,
    },
    (table) => [
        unique("payroll_periods_year_month_unique").on(table.year, table.month),
        check("payroll_periods_month_range", sql`${table.month} >= 1 and ${table.month} <= 12`),
        check("payroll_periods_year_range", sql`${table.year} >= 2000 and ${table.year} <= 2100`),
        index("payroll_periods_status_idx").on(table.status),
        index("payroll_periods_year_month_idx").on(table.year, table.month),
    ],
);

/** One payslip per employee per period. PDF is stored privately under file_key. */
export const payslipsTable = pgTable(
    "payslips",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        periodId: uuid()
            .notNull()
            .references(() => payrollPeriodsTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        status: payslipStatusEnum().notNull().default("DRAFT"),
        currency: text().notNull().default("INR"),
        gross: money().notNull(),
        net: money().notNull(),
        basic: money().notNull(),
        hra: money().notNull(),
        allowances: money().notNull(),
        deductions: money().notNull(),
        bonus: money().notNull().default(0),
        exGratia: money().notNull().default(0),
        notes: text(),
        fileKey: text().notNull(),
        fileName: text().notNull(),
        fileSize: integer().notNull(),
        contentType: text().notNull().default("application/pdf"),
        uploadedByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        publishedAt: timestamp({ withTimezone: true }),
        publishedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        ...timestamps,
    },
    (table) => [
        unique("payslips_employee_period_unique").on(table.employeeId, table.periodId),
        check("payslips_file_size_positive", sql`${table.fileSize} > 0`),
        check(
            "payslips_amounts_non_negative",
            sql`
            ${table.gross} >= 0 and ${table.net} >= 0 and ${table.basic} >= 0 and ${table.hra} >= 0
            and ${table.allowances} >= 0 and ${table.deductions} >= 0 and ${table.bonus} >= 0
            and ${table.exGratia} >= 0
        `,
        ),
        index("payslips_employee_idx").on(table.employeeId),
        index("payslips_period_idx").on(table.periodId),
        index("payslips_status_idx").on(table.status),
    ],
);
