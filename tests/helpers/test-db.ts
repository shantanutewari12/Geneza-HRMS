import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/drizzle/schemas";

/**
 * In-process Postgres (PGlite) with the REAL migrations applied, including triggers and constraints.
 * Tests mock `@/server/database/client` with this so production code runs unchanged.
 */
export async function createTestDatabase() {
    const client = new PGlite();
    const db = drizzle(client, { schema, casing: "snake_case" });
    await migrate(db, { migrationsFolder: join(process.cwd(), "src", "drizzle", "migrations") });
    return db;
}

/** Empties every application table (keeps the migration bookkeeping). */
export async function resetTestDatabase(db: unknown) {
    const client = (db as { $client: PGlite }).$client;
    const { rows } = await client.query<{ tablename: string }>(
        `select tablename from pg_tables where schemaname = 'public'`,
    );
    if (rows.length === 0) return;
    const tables = rows.map((row) => `"${row.tablename}"`).join(", ");
    await client.exec(`truncate table ${tables} restart identity cascade`);
}
