import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/server/database/client";
import { checkDatabaseHealth } from "@/server/services/health";

export function getDatabaseHealth() {
    return checkDatabaseHealth(() => db.execute(sql`select 1`));
}
