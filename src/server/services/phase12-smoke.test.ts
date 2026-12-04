import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { usersTable } from "@/drizzle/schemas";
import { istInstant } from "@/features/attendance/utils/ist";
import { punchSchema } from "@/features/attendance/schemas";
import { applyLeaveSchema, createLeaveTypeSchema } from "@/features/leave/schemas";
import { ForbiddenError } from "@/lib/errors";
import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { db } from "@/server/database/client";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import { assignAsset, createAsset, listMyAssets } from "@/server/services/assets";
import { recordPunch } from "@/server/services/attendance";
import { createHelpdeskTicket, listMyHelpdeskTickets } from "@/server/services/helpdesk";
import { applyForLeave, createLeaveType, listMyLeaves } from "@/server/services/leave";
import { initiateOffboarding } from "@/server/services/offboarding";

let fx: OrgFixture;
const NOW = istInstant("2026-12-10", "09:00");
const CHENNAI = { status: "SHARED" as const, latitude: 13.0827, longitude: 80.2707, accuracy: 20 };

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
});

type Roles = Parameters<typeof actorFor>[1];

async function person(overrides: Parameters<typeof addEmployee>[1] = {}, roles: Roles = ["EMPLOYEE"]) {
    const { employee } = await addEmployee(fx, overrides);
    const [user] = await db
        .insert(usersTable)
        .values({ email: employee.workEmail, name: employee.firstName, passwordHash: "not-a-real-hash" })
        .returning();
    const linked = (await updateEmployeeRow(employee.id, {
        userId: user!.id,
        status: "ACTIVE",
    }))!;
    return { employee: linked, actor: actorFor(linked, roles), user: user! };
}

describe("Phase 12 smoke — happy-path chains", () => {
    it("lets an employee punch attendance and see today recorded", async () => {
        const worker = await person({ firstName: "Wes" });
        const result = await recordPunch({
            actor: worker.actor,
            input: punchSchema.parse({
                kind: "IN",
                idempotencyKey: crypto.randomUUID(),
                location: CHENNAI,
            }),
            now: NOW,
        });
        expect(result.punch.kind).toBe("IN");
        expect(result.punch.workDate).toBe("2026-12-10");
    });

    it("lets HR seed a leave type then an employee apply and list own leave", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });

        const leaveType = await createLeaveType({
            actor: hr.actor,
            input: createLeaveTypeSchema.parse({
                code: "CL",
                name: "Casual leave",
                description: null,
                annualDays: 12,
                carryForwardMax: 0,
                isPaid: true,
                allowHalfDay: true,
                countNonWorkingDays: false,
                minNoticeDays: 0,
                maxPastDays: 0,
                maxConsecutiveDays: null,
                applicableGender: null,
                isActive: true,
            }),
        });

        const request = await applyForLeave({
            actor: worker.actor,
            input: applyLeaveSchema.parse({
                leaveTypeId: leaveType.id,
                startDate: "2026-12-14",
                endDate: "2026-12-14",
                reason: "Family function",
            }),
            now: NOW,
        });
        expect(request.status).toBe("PENDING");

        const listed = await listMyLeaves({ actor: worker.actor, filter: {} });
        expect(listed.items.map((item) => item.id)).toContain(request.id);
    });

    it("lets an employee create a helpdesk ticket and list it on their queue", async () => {
        const worker = await person({ firstName: "Wes" });
        const ticket = await createHelpdeskTicket({
            actor: worker.actor,
            input: {
                category: "IT",
                title: "VPN down",
                description: "Cannot connect remotely",
                priority: "HIGH",
            },
        });
        const mine = await listMyHelpdeskTickets({ actor: worker.actor, filter: {} });
        expect(mine.items.map((item) => item.id)).toContain(ticket.id);
    });
});

describe("Phase 12 smoke — cross-module isolation", () => {
    it("requires HR to initiate offboarding while employees can view own assets", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });

        await expect(
            initiateOffboarding({
                actor: worker.actor,
                input: {
                    employeeId: worker.employee.id,
                    lastWorkingDate: "2026-12-31",
                    reason: "Resignation",
                },
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);

        const started = await initiateOffboarding({
            actor: hr.actor,
            input: {
                employeeId: worker.employee.id,
                lastWorkingDate: "2026-12-31",
                reason: "Resignation",
            },
        });
        expect(started.case.status).toBe("IN_PROGRESS");

        const asset = await createAsset({
            actor: hr.actor,
            input: {
                assetTag: "LAP-9001",
                name: "MacBook",
                category: "LAPTOP",
                serialNumber: "SN-9001",
                notes: null,
                status: "AVAILABLE",
            },
        });
        await assignAsset({
            actor: hr.actor,
            input: { assetId: asset.id, employeeId: worker.employee.id },
        });

        const mine = await listMyAssets({ actor: worker.actor, filter: { currentOnly: true } });
        expect(mine.items.some((item) => item.assetId === asset.id)).toBe(true);
    });
});
