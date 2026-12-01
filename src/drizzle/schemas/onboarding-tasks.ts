import { index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { employeesTable } from "./employees";
import { onboardingTaskStatusEnum } from "./enums";
import { id, timestamps } from "./shared";
import { usersTable } from "./users";

export const onboardingTasksTable = pgTable(
    "onboarding_tasks",
    {
        id,
        employeeId: uuid()
            .notNull()
            .references(() => employeesTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        title: text().notNull(),
        sortOrder: integer().notNull().default(0),
        status: onboardingTaskStatusEnum().notNull().default("PENDING"),
        completedAt: timestamp({ withTimezone: true }),
        completedByUserId: uuid().references(() => usersTable.id, { onDelete: "set null", onUpdate: "cascade" }),
        ...timestamps,
    },
    (table) => [
        unique("onboarding_tasks_employee_title_unique").on(table.employeeId, table.title),
        index("onboarding_tasks_employee_id_idx").on(table.employeeId),
    ],
);
