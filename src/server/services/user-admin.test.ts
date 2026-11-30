import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { eq } from "drizzle-orm";
import { usersTable } from "@/drizzle/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { findUserById } from "@/server/database/data-store/users";
import { verifyPassword } from "@/server/services/password";
import { changeOwnPassword, createUserAccount, setUserActive, updateUserRoles } from "@/server/services/user-admin";

const PASSWORD = "Correct-Horse-9";

async function account(
    email: string,
    roles: Parameters<typeof createUserAccount>[0]["roles"] = [],
    actorUserId: string | null = null,
) {
    return createUserAccount({ email, name: email.split("@")[0]!, password: PASSWORD, roles, actorUserId });
}

beforeEach(async () => {
    await resetTestDatabase(db);
});

describe("createUserAccount", () => {
    it("creates the user with a hashed password, the EMPLOYEE base role and an audit record", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        const user = await account("arjun@geneza.test", ["HR"], admin.id);

        const stored = await findUserById(user.id);
        expect(stored?.roles.sort()).toEqual(["EMPLOYEE", "HR"]);
        expect(stored?.passwordHash).not.toContain(PASSWORD);
        expect(await verifyPassword(PASSWORD, stored!.passwordHash)).toBe(true);

        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "USER_CREATED" });
        const entry = items.find((item) => item.entityId === user.id);
        expect(entry?.actorUserId).toBe(admin.id);
        expect(JSON.stringify(entry)).not.toContain(stored!.passwordHash);
        expect(entry?.after).toMatchObject({ email: "arjun@geneza.test", roles: ["EMPLOYEE", "HR"] });
    });

    it("normalises the email and rejects duplicates case-insensitively", async () => {
        await account("Dup@Geneza.test");
        await expect(account("dup@geneza.TEST")).rejects.toBeInstanceOf(ConflictError);
    });

    it("rejects weak passwords", async () => {
        await expect(
            createUserAccount({ email: "w@geneza.test", name: "W", password: "weak", roles: [], actorUserId: null }),
        ).rejects.toThrow();
    });
});

describe("updateUserRoles", () => {
    it("replaces roles, always keeps EMPLOYEE, and audits before/after", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        const user = await account("priya@geneza.test", ["HR"], admin.id);

        const after = await updateUserRoles({ actorUserId: admin.id, userId: user.id, roles: ["MANAGER"] });
        expect(after.sort()).toEqual(["EMPLOYEE", "MANAGER"]);

        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "ROLES_UPDATED" });
        expect(items[0]).toMatchObject({
            entityId: user.id,
            actorUserId: admin.id,
            before: { roles: ["HR", "EMPLOYEE"] },
            after: { roles: ["MANAGER", "EMPLOYEE"] },
        });
    });

    it("does not write an audit record when nothing changed", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        const user = await account("priya@geneza.test", ["HR"], admin.id);
        await updateUserRoles({ actorUserId: admin.id, userId: user.id, roles: ["HR"] });
        const { total } = await listAuditLogs({ offset: 0, limit: 10, action: "ROLES_UPDATED" });
        expect(total).toBe(0);
    });

    it("prevents an admin from removing their own SUPER_ADMIN role", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        await account("second@geneza.test", ["SUPER_ADMIN"], admin.id);
        await expect(
            updateUserRoles({ actorUserId: admin.id, userId: admin.id, roles: ["HR"] }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("prevents removing the last active SUPER_ADMIN", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        const other = await account("other@geneza.test", ["SUPER_ADMIN"], admin.id);
        await setUserActive({ actorUserId: admin.id, userId: other.id, isActive: false });
        await expect(updateUserRoles({ actorUserId: other.id, userId: admin.id, roles: [] })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });

    it("throws NotFound for an unknown user", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        await expect(
            updateUserRoles({ actorUserId: admin.id, userId: crypto.randomUUID(), roles: ["HR"] }),
        ).rejects.toBeInstanceOf(NotFoundError);
    });
});

describe("setUserActive", () => {
    it("deactivation revokes existing sessions by bumping tokenVersion, and is audited", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        const user = await account("arjun@geneza.test", [], admin.id);
        const before = await findUserById(user.id);

        await setUserActive({ actorUserId: admin.id, userId: user.id, isActive: false });
        const after = await findUserById(user.id);
        expect(after?.isActive).toBe(false);
        expect(after!.tokenVersion).toBeGreaterThan(before!.tokenVersion);

        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "USER_DEACTIVATED" });
        expect(items[0]).toMatchObject({ entityId: user.id, actorUserId: admin.id });
    });

    it("reactivation clears lockout state", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        const user = await account("arjun@geneza.test", [], admin.id);
        await setUserActive({ actorUserId: admin.id, userId: user.id, isActive: false });
        await db
            .update(usersTable)
            .set({ failedLoginAttempts: 5, lockedUntil: new Date(Date.now() + 60_000) })
            .where(eq(usersTable.id, user.id));
        await setUserActive({ actorUserId: admin.id, userId: user.id, isActive: true });
        const after = await findUserById(user.id);
        expect(after).toMatchObject({ isActive: true, failedLoginAttempts: 0, lockedUntil: null });
        expect((await listAuditLogs({ offset: 0, limit: 10, action: "USER_REACTIVATED" })).total).toBe(1);
    });

    it("prevents deactivating yourself", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        await expect(
            setUserActive({ actorUserId: admin.id, userId: admin.id, isActive: false }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("prevents deactivating the last active SUPER_ADMIN", async () => {
        const admin = await account("root@geneza.test", ["SUPER_ADMIN"]);
        const other = await account("other@geneza.test", ["SUPER_ADMIN"], admin.id);
        await setUserActive({ actorUserId: admin.id, userId: other.id, isActive: false });
        // `other` is now inactive; admin is the last active super admin and cannot be removed by anyone.
        await expect(
            setUserActive({ actorUserId: other.id, userId: admin.id, isActive: false }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });
});

describe("changeOwnPassword", () => {
    it("requires the current password", async () => {
        const user = await account("arjun@geneza.test");
        await expect(
            changeOwnPassword({ userId: user.id, currentPassword: "Wrong-Pass-1", newPassword: "Brand-New-Pass-7" }),
        ).rejects.toThrow(/current password/i);
    });

    it("updates the hash, clears the temp-password flag, revokes sessions and audits without secrets", async () => {
        const user = await createUserAccount({
            email: "temp@geneza.test",
            name: "Temp",
            password: PASSWORD,
            roles: [],
            actorUserId: null,
            mustChangePassword: true,
        });
        const before = await findUserById(user.id);
        expect(before?.mustChangePassword).toBe(true);

        await changeOwnPassword({ userId: user.id, currentPassword: PASSWORD, newPassword: "Brand-New-Pass-7" });

        const after = await findUserById(user.id);
        expect(after?.mustChangePassword).toBe(false);
        expect(after!.tokenVersion).toBeGreaterThan(before!.tokenVersion);
        expect(await verifyPassword("Brand-New-Pass-7", after!.passwordHash)).toBe(true);
        expect(await verifyPassword(PASSWORD, after!.passwordHash)).toBe(false);

        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "PASSWORD_CHANGED" });
        expect(items).toHaveLength(1);
        const serialised = JSON.stringify(items[0]);
        expect(serialised).not.toContain("Brand-New-Pass-7");
        expect(serialised).not.toContain(after!.passwordHash);
    });

    it("enforces the password policy on the new password", async () => {
        const user = await account("arjun@geneza.test");
        await expect(
            changeOwnPassword({ userId: user.id, currentPassword: PASSWORD, newPassword: "weak" }),
        ).rejects.toThrow();
    });
});
