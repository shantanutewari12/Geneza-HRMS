import "server-only";
import { and, count, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { userRolesTable, usersTable } from "@/drizzle/schemas";
import { USER_ROLES, type UserRole } from "@/features/auth/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type UserRecord = typeof usersTable.$inferSelect;
export type UserWithRoles = UserRecord & { roles: UserRole[] };

async function loadRoles(userId: string, executor: Executor): Promise<UserRole[]> {
    const rows = await executor
        .select({ role: userRolesTable.role })
        .from(userRolesTable)
        .where(eq(userRolesTable.userId, userId));
    const held = new Set(rows.map((row) => row.role));
    return USER_ROLES.filter((role) => held.has(role));
}

export async function findUserById(userId: string, executor: Executor = db): Promise<UserWithRoles | undefined> {
    const [user] = await executor.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    return user ? { ...user, roles: await loadRoles(user.id, executor) } : undefined;
}

/** Locks the row for the rest of the transaction so concurrent admin operations cannot interleave. */
export async function findUserByIdForUpdate(userId: string, tx: Transaction): Promise<UserWithRoles | undefined> {
    const [user] = await tx.select().from(usersTable).where(eq(usersTable.id, userId)).for("update").limit(1);
    return user ? { ...user, roles: await loadRoles(user.id, tx) } : undefined;
}

/** `email` must already be normalised (lowercase, trimmed). */
export async function findUserByEmail(email: string, executor: Executor = db): Promise<UserWithRoles | undefined> {
    const [user] = await executor.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
    return user ? { ...user, roles: await loadRoles(user.id, executor) } : undefined;
}

type NewUser = { email: string; name: string; passwordHash: string; mustChangePassword: boolean };

export async function createUser(values: NewUser, executor: Executor = db): Promise<UserRecord> {
    const [user] = await executor
        .insert(usersTable)
        .values({ ...values, email: values.email.toLowerCase(), passwordChangedAt: new Date() })
        .returning();
    if (!user) throw new Error("Failed to create user");
    return user;
}

/** Replaces the user's roles. Returns the previous and the new set so the caller can audit the change. */
export async function replaceUserRoles(
    userId: string,
    roles: readonly UserRole[],
    assignedByUserId: string | null,
    tx: Transaction,
) {
    const before = await loadRoles(userId, tx);
    const wanted = new Set(roles);
    const toRemove = before.filter((role) => !wanted.has(role));
    const toAdd = roles.filter((role) => !before.includes(role));

    for (const role of toRemove) {
        await tx.delete(userRolesTable).where(and(eq(userRolesTable.userId, userId), eq(userRolesTable.role, role)));
    }
    if (toAdd.length > 0) {
        await tx.insert(userRolesTable).values(toAdd.map((role) => ({ userId, role, assignedByUserId })));
    }
    return { before, after: await loadRoles(userId, tx) };
}

/** Number of ACTIVE users holding `role`, excluding `excludeUserId` (used for last-super-admin protection). */
export async function countActiveUsersWithRole(role: UserRole, excludeUserId: string, tx: Transaction) {
    const [row] = await tx
        .select({ total: count() })
        .from(userRolesTable)
        .innerJoin(usersTable, eq(usersTable.id, userRolesTable.userId))
        .where(and(eq(userRolesTable.role, role), eq(usersTable.isActive, true), ne(usersTable.id, excludeUserId)));
    return row?.total ?? 0;
}

export async function setUserActiveState(userId: string, isActive: boolean, tx: Transaction) {
    await tx
        .update(usersTable)
        .set({
            isActive,
            // Deactivation invalidates every session issued so far.
            tokenVersion: sql`${usersTable.tokenVersion} + ${isActive ? 0 : 1}`,
            ...(isActive ? { failedLoginAttempts: 0, lockedUntil: null } : {}),
        })
        .where(eq(usersTable.id, userId));
}

export async function setUserPassword(userId: string, passwordHash: string, tx: Transaction, now = new Date()) {
    await tx
        .update(usersTable)
        .set({
            passwordHash,
            mustChangePassword: false,
            passwordChangedAt: now,
            failedLoginAttempts: 0,
            lockedUntil: null,
            // Forces every existing session (including this one) to sign in again with the new password.
            tokenVersion: sql`${usersTable.tokenVersion} + 1`,
        })
        .where(eq(usersTable.id, userId));
}

export async function resetLoginFailures(userId: string, executor: Executor = db) {
    await executor
        .update(usersTable)
        .set({ failedLoginAttempts: 0, lockedUntil: null })
        .where(eq(usersTable.id, userId));
}

export async function recordSuccessfulLogin(userId: string, now: Date, executor: Executor = db) {
    await executor
        .update(usersTable)
        .set({ failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: now })
        .where(eq(usersTable.id, userId));
}

/** Atomically increments the failure counter and locks the account once the threshold is reached. */
export async function recordFailedLogin(
    userId: string,
    options: { maxAttempts: number; lockUntil: Date },
    executor: Executor = db,
): Promise<{ failedLoginAttempts: number; lockedNow: boolean }> {
    const [row] = await executor
        .update(usersTable)
        .set({
            failedLoginAttempts: sql`${usersTable.failedLoginAttempts} + 1`,
            lockedUntil: sql`case when ${usersTable.failedLoginAttempts} + 1 >= ${options.maxAttempts} then ${options.lockUntil.toISOString()}::timestamptz else ${usersTable.lockedUntil} end`,
        })
        .where(eq(usersTable.id, userId))
        .returning({ failedLoginAttempts: usersTable.failedLoginAttempts });
    const attempts = row?.failedLoginAttempts ?? 0;
    return { failedLoginAttempts: attempts, lockedNow: attempts >= options.maxAttempts };
}

export type UserListFilter = { offset: number; limit: number; search?: string };

export async function listUsers({ offset, limit, search }: UserListFilter) {
    const term = search ? `%${search.replace(/[%_\\]/g, "\\$&")}%` : null;
    const where = term ? or(ilike(usersTable.name, term), ilike(usersTable.email, term)) : undefined;

    const [rows, [totals]] = await Promise.all([
        db
            .select({
                id: usersTable.id,
                name: usersTable.name,
                email: usersTable.email,
                isActive: usersTable.isActive,
                lastLoginAt: usersTable.lastLoginAt,
                lockedUntil: usersTable.lockedUntil,
                createdAt: usersTable.createdAt,
            })
            .from(usersTable)
            .where(where)
            .orderBy(desc(usersTable.createdAt), usersTable.email)
            .limit(limit)
            .offset(offset),
        db.select({ total: count() }).from(usersTable).where(where),
    ]);

    const roleRows = rows.length
        ? await db
              .select({ userId: userRolesTable.userId, role: userRolesTable.role })
              .from(userRolesTable)
              .where(
                  inArray(
                      userRolesTable.userId,
                      rows.map((row) => row.id),
                  ),
              )
        : [];

    const items = rows.map((row) => {
        const held = new Set(roleRows.filter((r) => r.userId === row.id).map((r) => r.role));
        return { ...row, roles: USER_ROLES.filter((role) => held.has(role)) };
    });
    return { items, total: totals?.total ?? 0 };
}
