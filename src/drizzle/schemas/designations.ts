import { boolean, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { id, timestamps } from "./shared";

export const designationsTable = pgTable(
    "designations",
    {
        id,
        name: text().notNull(),
        isActive: boolean().notNull().default(true),
        ...timestamps,
    },
    (table) => [uniqueIndex("designations_name_unique").on(sql`lower(${table.name})`)],
);
