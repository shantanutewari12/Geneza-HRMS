import { sql } from "drizzle-orm";
import {
    check,
    date,
    index,
    integer,
    pgSequence,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
    type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { departmentsTable } from "./departments";
import { designationsTable } from "./designations";
import { employeeStatusEnum, employmentTypeEnum, genderEnum } from "./enums";
import { id, timestamps } from "./shared";
import { usersTable } from "./users";

/** Source of the GS-XXXX employee codes. Gaps are possible after a rolled-back insert; codes are never reused. */
export const employeeCodeSequence = pgSequence("employee_code_seq", { startWith: 1, increment: 1 });

export const employeesTable = pgTable(
    "employees",
    {
        id,
        employeeCode: text().notNull(),
        /** The sign-in account, when one exists. Employees without an account can still be recorded by HR. */
        userId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),

        firstName: text().notNull(),
        lastName: text(),
        /** Lowercase company email; also the sign-in email for linked accounts. */
        workEmail: text().notNull(),
        workLocation: text(),

        employmentType: employmentTypeEnum().notNull().default("FULL_TIME"),
        status: employeeStatusEnum().notNull().default("ONBOARDING"),
        dateOfJoining: date({ mode: "string" }).notNull(),
        exitDate: date({ mode: "string" }),

        departmentId: uuid().references(() => departmentsTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        designationId: uuid().references(() => designationsTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        /** Reporting manager: approves leave/timesheets and appears above this person in the org chart. */
        managerId: uuid().references((): AnyPgColumn => employeesTable.id, {
            onDelete: "set null",
            onUpdate: "cascade",
        }),
        /** Team lead: delegated, limited approvals for the people they lead. */
        teamLeadId: uuid().references((): AnyPgColumn => employeesTable.id, {
            onDelete: "set null",
            onUpdate: "cascade",
        }),
        /** Onboarding buddy / mentor. */
        buddyId: uuid().references((): AnyPgColumn => employeesTable.id, { onDelete: "set null", onUpdate: "cascade" }),

        // HR-controlled personal details (visible to HR and the employee only).
        phone: text(),
        personalEmail: text(),
        dateOfBirth: date({ mode: "string" }),
        gender: genderEnum(),
        addressLine: text(),
        city: text(),
        state: text(),
        postalCode: text(),
        emergencyContactName: text(),
        emergencyContactPhone: text(),
        emergencyContactRelation: text(),

        /** Printed on the digital ID card (e.g. "O-ve"). */
        bloodGroup: text(),
        /** Private storage key for the ID-card / profile photo. Never served from public/. */
        photoFileKey: text(),
        photoContentType: text(),
        photoFileSize: integer(),
        photoUpdatedAt: timestamp({ withTimezone: true }),

        ...timestamps,
    },
    (table) => [
        uniqueIndex("employees_employee_code_unique").on(table.employeeCode),
        uniqueIndex("employees_work_email_unique").on(table.workEmail),
        uniqueIndex("employees_user_id_unique").on(table.userId),
        check("employees_work_email_lowercase", sql`${table.workEmail} = lower(${table.workEmail})`),
        check("employees_manager_not_self", sql`${table.managerId} is null or ${table.managerId} <> ${table.id}`),
        check("employees_team_lead_not_self", sql`${table.teamLeadId} is null or ${table.teamLeadId} <> ${table.id}`),
        check("employees_buddy_not_self", sql`${table.buddyId} is null or ${table.buddyId} <> ${table.id}`),
        check("employees_photo_file_size_positive", sql`${table.photoFileSize} is null or ${table.photoFileSize} > 0`),
        index("employees_department_id_idx").on(table.departmentId),
        index("employees_manager_id_idx").on(table.managerId),
        index("employees_team_lead_id_idx").on(table.teamLeadId),
        index("employees_status_idx").on(table.status),
    ],
);
