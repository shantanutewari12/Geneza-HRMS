import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { serverEnv } from "@/data/env/server";
import * as schema from "@/drizzle/schemas";

const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres> };

// Reuse one connection pool across Next.js dev hot reloads.
const pgClient =
    globalForDb.pgClient ??
    postgres(serverEnv.DATABASE_URL, {
        max: serverEnv.NODE_ENV === "production" ? 10 : 5,
        idle_timeout: 20,
        connect_timeout: 10,
    });

if (serverEnv.NODE_ENV !== "production") globalForDb.pgClient = pgClient;

export const db = drizzle(pgClient, { schema, casing: "snake_case" });

export type Database = typeof db;
/** The `tx` handed to `db.transaction(...)`: DataStore functions accept either. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
