import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { sql } from "drizzle-orm";
import { db } from "@/server/database/client";
import { listAuditLogs, writeAuditLog } from "@/server/database/data-store/audit-logs";
import { createUser } from "@/server/database/data-store/users";

async function makeUser(email = "admin@geneza.test") {
    return createUser({ email, name: "Admin", passwordHash: "x", mustChangePassword: false });
}

beforeEach(async () => {
    await resetTestDatabase(db);
});

describe("writeAuditLog", () => {
    it("records actor, entity, action, change set and context", async () => {
        const actor = await makeUser();
        await writeAuditLog({
            actorUserId: actor.id,
            action: "ROLES_UPDATED",
            entityType: "user",
            entityId: actor.id,
            before: { roles: ["EMPLOYEE"] },
            after: { roles: ["EMPLOYEE", "HR"] },
            context: { ip: "10.0.0.1" },
        });
        const page = await listAuditLogs({ offset: 0, limit: 10 });
        expect(page.total).toBe(1);
        expect(page.items[0]).toMatchObject({
            action: "ROLES_UPDATED",
            entityType: "user",
            actorName: "Admin",
            before: { roles: ["EMPLOYEE"] },
            after: { roles: ["EMPLOYEE", "HR"] },
        });
        expect(page.items[0]?.createdAt).toBeInstanceOf(Date);
    });

    it("redacts secrets even if a caller passes them by mistake", async () => {
        const actor = await makeUser();
        await writeAuditLog({
            actorUserId: actor.id,
            action: "USER_CREATED",
            entityType: "user",
            entityId: actor.id,
            after: { email: "a@b.co", passwordHash: "$2a$12$secret", nested: { apiKey: "k" } },
        });
        const { items } = await listAuditLogs({ offset: 0, limit: 10 });
        const serialised = JSON.stringify(items[0]);
        expect(serialised).not.toContain("$2a$12$secret");
        expect(serialised).not.toContain('"k"');
        expect(items[0]?.after).toMatchObject({ email: "a@b.co", passwordHash: "[REDACTED]" });
    });

    it("allows system events with no actor", async () => {
        await writeAuditLog({ actorUserId: null, action: "LOGIN_LOCKED", entityType: "user", entityId: "x" });
        const { items } = await listAuditLogs({ offset: 0, limit: 10 });
        expect(items[0]).toMatchObject({ actorUserId: null, actorName: null });
    });
});

describe("append-only guarantee (database trigger)", () => {
    it("rejects UPDATE of an audit record", async () => {
        await writeAuditLog({ actorUserId: null, action: "LOGIN_LOCKED", entityType: "user" });
        await expect(db.execute(sql`update audit_logs set action = 'TAMPERED'`)).rejects.toMatchObject({
            cause: { message: expect.stringMatching(/append-only/) },
        });
    });

    it("rejects DELETE of an audit record", async () => {
        await writeAuditLog({ actorUserId: null, action: "LOGIN_LOCKED", entityType: "user" });
        await expect(db.execute(sql`delete from audit_logs`)).rejects.toMatchObject({
            cause: { message: expect.stringMatching(/append-only/) },
        });
    });
});

describe("listAuditLogs", () => {
    it("filters by action and entity, newest first, with pagination", async () => {
        const actor = await makeUser();
        for (let index = 0; index < 5; index++) {
            await writeAuditLog({
                actorUserId: actor.id,
                action: "ROLES_UPDATED",
                entityType: "user",
                entityId: `u${index}`,
            });
        }
        await writeAuditLog({ actorUserId: actor.id, action: "PASSWORD_CHANGED", entityType: "user", entityId: "u9" });

        const roles = await listAuditLogs({ offset: 0, limit: 2, action: "ROLES_UPDATED" });
        expect(roles.total).toBe(5);
        expect(roles.items).toHaveLength(2);

        const second = await listAuditLogs({ offset: 2, limit: 2, action: "ROLES_UPDATED" });
        expect(second.items.map((i) => i.id)).not.toEqual(roles.items.map((i) => i.id));

        const all = await listAuditLogs({ offset: 0, limit: 50 });
        expect(all.items[0]?.action).toBe("PASSWORD_CHANGED");
    });
});
