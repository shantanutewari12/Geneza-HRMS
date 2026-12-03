import { sql } from "drizzle-orm";
import {
    boolean,
    check,
    date,
    doublePrecision,
    index,
    pgTable,
    text,
    timestamp,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";
import { employeesTable } from "./employees";
import {
    correctionStatusEnum,
    locationStatusEnum,
    punchKindEnum,
    punchReviewReasonEnum,
    punchSourceEnum,
} from "./enums";
import { id, timestamps } from "./shared";
import { usersTable } from "./users";

/**
 * "This is what my day really looked like." Employees request one, HR approves or rejects it; HR can also record one
 * directly (created already approved). Approval replaces that day's punches.
 */
export const attendanceCorrectionsTable = pgTable(
    "attendance_corrections",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        /** The IST calendar day being corrected. */
        workDate: date({ mode: "string" }).notNull(),
        clockIn: timestamp({ withTimezone: true }).notNull(),
        clockOut: timestamp({ withTimezone: true }).notNull(),
        reason: text().notNull(),
        status: correctionStatusEnum().notNull().default("PENDING"),
        requestedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        reviewedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        reviewedAt: timestamp({ withTimezone: true }),
        reviewNote: text(),
        ...timestamps,
    },
    (table) => [
        check("attendance_corrections_clock_order", sql`${table.clockOut} > ${table.clockIn}`),
        // One open request per employee and day, so HR never reviews two competing versions of the same day.
        uniqueIndex("attendance_corrections_one_pending_per_day")
            .on(table.employeeId, table.workDate)
            .where(sql`${table.status} = 'PENDING'`),
        index("attendance_corrections_employee_idx").on(table.employeeId, table.workDate),
        index("attendance_corrections_status_idx").on(table.status),
    ],
);

/** Every clock in / clock out. Rows are never edited: a correction voids the day's punches and adds new ones. */
export const attendancePunchesTable = pgTable(
    "attendance_punches",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        kind: punchKindEnum().notNull(),
        /** The authoritative time of the punch (server time, or the device time of a vetted offline punch). */
        punchedAt: timestamp({ withTimezone: true }).notNull(),
        /** When the server actually received it. Differs from `punchedAt` for offline punches. */
        serverReceivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
        /** What the device clock said, kept for the review of suspicious discrepancies. */
        deviceTime: timestamp({ withTimezone: true }),
        /** The IST calendar day of `punchedAt`. */
        workDate: date({ mode: "string" }).notNull(),
        source: punchSourceEnum().notNull().default("WEB"),
        /**
         * Where the device was at the tap, as a place name only. The coordinates are used once to look the place up and are
         * never stored. Null for corrections.
         */
        locationCity: text(),
        locationState: text(),
        locationCountry: text(),
        /** Reported accuracy radius in metres. */
        locationAccuracyM: doublePrecision(),
        locationStatus: locationStatusEnum(),
        /** Generated per tap on the device: retries and double submits resolve to the same row. */
        idempotencyKey: text().notNull(),
        needsReview: boolean().notNull().default(false),
        reviewReason: punchReviewReasonEnum(),
        reviewedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        reviewedAt: timestamp({ withTimezone: true }),
        /** The correction that produced this punch, if any. */
        correctionId: uuid().references(() => attendanceCorrectionsTable.id, {
            onDelete: "set null",
            onUpdate: "cascade",
        }),
        /** Set when a correction replaced this punch. Voided punches are history only. */
        voidedAt: timestamp({ withTimezone: true }),
        ...timestamps,
    },
    (table) => [
        unique("attendance_punches_employee_idempotency_unique").on(table.employeeId, table.idempotencyKey),
        index("attendance_punches_employee_day_idx").on(table.employeeId, table.workDate),
        index("attendance_punches_employee_time_idx").on(table.employeeId, table.punchedAt),
        index("attendance_punches_work_date_idx").on(table.workDate),
        index("attendance_punches_needs_review_idx")
            .on(table.needsReview)
            .where(sql`${table.needsReview} and ${table.reviewedAt} is null`),
    ],
);

/** Company holidays. Managed by HR; everyone sees them on their calendar. */
export const holidaysTable = pgTable(
    "holidays",
    {
        id,
        date: date({ mode: "string" }).notNull(),
        name: text().notNull(),
        ...timestamps,
    },
    (table) => [uniqueIndex("holidays_date_unique").on(table.date)],
);
