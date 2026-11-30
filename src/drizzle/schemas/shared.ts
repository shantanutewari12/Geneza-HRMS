import { timestamp, uuid } from "drizzle-orm/pg-core";

/** Primary key shared by every table. */
export const id = uuid().primaryKey().defaultRandom();

/** Actual instants are always timezone-aware. Calendar days use `date` columns instead. */
export const createdAt = timestamp({ withTimezone: true }).notNull().defaultNow();
export const updatedAt = timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const timestamps = { createdAt, updatedAt };
