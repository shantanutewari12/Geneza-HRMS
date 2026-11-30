import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { createActionRunner } from "@/server/actions/secure-action";
import { buildActor } from "@/server/access-control/actor";

const hrActor = buildActor({
    userId: "u1",
    email: "hr@geneza.test",
    name: "HR",
    roles: ["HR"],
    mustChangePassword: false,
});
const employeeActor = buildActor({
    userId: "u2",
    email: "e@geneza.test",
    name: "Emp",
    roles: ["EMPLOYEE"],
    mustChangePassword: false,
});

const schema = z.object({ name: z.string().min(2) });

function runnerFor(actor: ReturnType<typeof buildActor> | null) {
    const logError = vi.fn();
    return { secureAction: createActionRunner({ getActor: async () => actor, logError }), logError };
}

describe("secureAction", () => {
    it("rejects unauthenticated callers before touching the handler", async () => {
        const { secureAction } = runnerFor(null);
        const handler = vi.fn();
        const action = secureAction({ permission: "employee:manage", schema, handler });
        const result = await action({ name: "ok" });
        expect(result).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
        expect(handler).not.toHaveBeenCalled();
    });

    it("rejects callers without the permission and does not leak validation details", async () => {
        const { secureAction } = runnerFor(employeeActor);
        const handler = vi.fn();
        const action = secureAction({ permission: "employee:manage", schema, handler });
        const result = await action({ name: "x" }); // also invalid input
        expect(result).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
        expect(result.ok === false && result.error.fieldErrors).toBeUndefined();
        expect(handler).not.toHaveBeenCalled();
    });

    it("accepts any-of permissions", async () => {
        const { secureAction } = runnerFor(hrActor);
        const action = secureAction({
            permission: ["payroll:manage", "employee:manage"],
            schema,
            handler: async ({ input }) => input.name,
        });
        expect(await action({ name: "Priya" })).toEqual({ ok: true, data: "Priya" });
    });

    it("validates input with Zod and returns field errors", async () => {
        const { secureAction } = runnerFor(hrActor);
        const handler = vi.fn();
        const action = secureAction({ permission: "employee:manage", schema, handler });
        const result = await action({ name: "x" });
        expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
        expect(result.ok === false && result.error.fieldErrors?.name).toBeDefined();
        expect(handler).not.toHaveBeenCalled();
    });

    it("passes the parsed input and the actor to the handler", async () => {
        const { secureAction } = runnerFor(hrActor);
        const handler = vi.fn(async ({ actor, input }) => `${actor.userId}:${input.name}`);
        const action = secureAction({ permission: "employee:manage", schema, handler });
        expect(await action({ name: "Priya", extra: "dropped" })).toEqual({ ok: true, data: "u1:Priya" });
        expect(handler.mock.calls[0]?.[0].input).toEqual({ name: "Priya" });
    });

    it("allows any authenticated user when no permission is required", async () => {
        const { secureAction } = runnerFor(employeeActor);
        const action = secureAction({ schema, handler: async () => "ok" });
        expect(await action({ name: "ok" })).toEqual({ ok: true, data: "ok" });
    });

    it("maps domain errors to safe results", async () => {
        const { secureAction } = runnerFor(hrActor);
        const forbidden = secureAction({
            schema,
            handler: async () => {
                throw new ForbiddenError("Not your employee");
            },
        });
        expect(await forbidden({ name: "ok" })).toMatchObject({
            ok: false,
            error: { code: "FORBIDDEN", message: "Not your employee" },
        });
        const missing = secureAction({
            schema,
            handler: async () => {
                throw new NotFoundError("Employee not found");
            },
        });
        expect(await missing({ name: "ok" })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    });

    it("hides unexpected error details from the client but logs them", async () => {
        const { secureAction, logError } = runnerFor(hrActor);
        const action = secureAction({
            schema,
            handler: async () => {
                throw new Error('duplicate key "users_email_unique" at postgres://hrms:pw@db/hrms');
            },
        });
        const result = await action({ name: "ok" });
        expect(result).toMatchObject({ ok: false, error: { code: "INTERNAL" } });
        expect(JSON.stringify(result)).not.toContain("postgres://");
        expect(logError).toHaveBeenCalledOnce();
    });

    it("blocks everything for users who must change their password, except opted-in actions", async () => {
        const pending = buildActor({
            userId: "u3",
            email: "t@geneza.test",
            name: "Temp",
            roles: ["HR"],
            mustChangePassword: true,
        });
        const { secureAction } = runnerFor(pending);
        const blocked = secureAction({ schema, handler: async () => "ok" });
        expect(await blocked({ name: "ok" })).toMatchObject({ ok: false, error: { code: "PASSWORD_CHANGE_REQUIRED" } });
        const allowed = secureAction({ schema, allowWhilePasswordChangeRequired: true, handler: async () => "ok" });
        expect(await allowed({ name: "ok" })).toEqual({ ok: true, data: "ok" });
    });
});
