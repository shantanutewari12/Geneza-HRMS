import { boolean, check, text, uniqueIndex, uuid, pgTable, type AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { employeesTable } from "./employees";
import { id, timestamps } from "./shared";

export const departmentsTable = pgTable(
    "departments",
    {
        id,
        name: text().notNull(),
        /** Short stable identifier, always uppercase. */
        code: text().notNull(),
        description: text(),
        /** Head of department (HOD). Gives that person department-level scope if they hold the HOD / Manager role. */
        headEmployeeId: uuid().references((): AnyPgColumn => employeesTable.id, {
            onDelete: "set null",
            onUpdate: "cascade",
        }),
        isActive: boolean().notNull().default(true),
        ...timestamps,
    },
    (table) => [
        uniqueIndex("departments_name_unique").on(sql`lower(${table.name})`),
        uniqueIndex("departments_code_unique").on(table.code),
        check("departments_code_uppercase", sql`${table.code} = upper(${table.code})`),
    ],
);
