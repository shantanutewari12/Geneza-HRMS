import { sql } from "drizzle-orm";
import {
    boolean,
    check,
    date,
    index,
    integer,
    numeric,
    pgTable,
    text,
    timestamp,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";
import { employeesTable } from "./employees";
import { genderEnum, leaveDayPartEnum, leaveStatusEnum } from "./enums";
import { id, timestamps } from "./shared";
import { usersTable } from "./users";

/** Days are whole or half, so one decimal place is all the precision there is. */
const halfDays = () => numeric({ precision: 5, scale: 1, mode: "number" });

/** A kind of leave HR has set up (casual, sick, earned ...) and the rules that go with it. */
export const leaveTypesTable = pgTable(
    "leave_types",
    {
        id,
        /** Short unique label, uppercase ("CL"). Never changes after creation. */
        code: text().notNull(),
        name: text().notNull(),
        description: text(),
        /** Days granted each year. Null: no limit (for example unpaid leave). */
        annualDays: halfDays(),
        /** The most unused days that roll into the next year. 0: none. */
        carryForwardMax: halfDays().notNull().default(0),
        isPaid: boolean().notNull().default(true),
        allowHalfDay: boolean().notNull().default(true),
        /** Count weekly offs and holidays inside the leave (for example maternity leave). */
        countNonWorkingDays: boolean().notNull().default(false),
        /** How many days ahead leave must be applied. */
        minNoticeDays: integer().notNull().default(0),
        /** How many days after the fact leave can still be applied for. */
        maxPastDays: integer().notNull().default(7),
        maxConsecutiveDays: integer(),
        /** Restricts the type to one gender (for example maternity leave). Null: everyone. */
        applicableGender: genderEnum(),
        /** Retired types stop being offered but stay on old requests and balances. */
        isActive: boolean().notNull().default(true),
        ...timestamps,
    },
    (table) => [
        uniqueIndex("leave_types_code_unique").on(table.code),
        check("leave_types_code_uppercase", sql`${table.code} = upper(${table.code})`),
        check("leave_types_days_not_negative", sql`${table.annualDays} is null or ${table.annualDays} >= 0`),
        check("leave_types_carry_forward_not_negative", sql`${table.carryForwardMax} >= 0`),
    ],
);

/**
 * What an employee has been granted for one leave type in one year. Used and pending days are never stored: they
 * are added up from the requests, so a balance can never drift from the requests behind it.
 */
export const leaveBalancesTable = pgTable(
    "leave_balances",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        leaveTypeId: uuid()
            .notNull()
            .references(() => leaveTypesTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        year: integer().notNull(),
        /** The year's allowance, fixed when the balance was first needed (prorated for joiners). */
        allocated: halfDays().notNull().default(0),
        /** Unused days brought in from the previous year. */
        carriedForward: halfDays().notNull().default(0),
        /** HR corrections, positive or negative. Every change is audited. */
        adjustment: halfDays().notNull().default(0),
        ...timestamps,
    },
    (table) => [unique("leave_balances_employee_type_year_unique").on(table.employeeId, table.leaveTypeId, table.year)],
);

/** One request for time off. Approval, rejection and cancellation change the status; rows are never deleted. */
export const leaveRequestsTable = pgTable(
    "leave_requests",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        leaveTypeId: uuid()
            .notNull()
            .references(() => leaveTypesTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        startDate: date({ mode: "string" }).notNull(),
        endDate: date({ mode: "string" }).notNull(),
        /** FULL, or one half of a single day. */
        dayPart: leaveDayPartEnum().notNull().default("FULL"),
        /** Counted working days (0.5 for a half day), worked out on the server when the request was made. */
        days: halfDays().notNull(),
        reason: text().notNull(),
        status: leaveStatusEnum().notNull().default("PENDING"),
        /** True when HR recorded the leave on the employee's behalf (created already approved). */
        recordedByHr: boolean().notNull().default(false),
        requestedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        decidedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        decidedAt: timestamp({ withTimezone: true }),
        decisionNote: text(),
        ...timestamps,
    },
    (table) => [
        check("leave_requests_dates_in_order", sql`${table.endDate} >= ${table.startDate}`),
        check("leave_requests_days_positive", sql`${table.days} > 0`),
        check(
            "leave_requests_half_day_is_single_date",
            sql`${table.dayPart} = 'FULL' or ${table.startDate} = ${table.endDate}`,
        ),
        index("leave_requests_employee_idx").on(table.employeeId, table.startDate),
        index("leave_requests_status_idx").on(table.status),
        index("leave_requests_dates_idx").on(table.startDate, table.endDate),
    ],
);
