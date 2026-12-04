import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { usersTable } from "@/drizzle/schemas";
import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { ConflictError, ForbiddenError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { findEmployeeById, updateEmployeeRow } from "@/server/database/data-store/employees";
import { assignAsset, createAsset, listMyAssets, returnAsset } from "@/server/services/assets";
import {
    assignHelpdeskTicket,
    createHelpdeskTicket,
    getHelpdeskTicket,
    listManageHelpdeskTickets,
    listMyHelpdeskTickets,
    updateHelpdeskTicketStatus,
} from "@/server/services/helpdesk";
import { completeOffboarding, initiateOffboarding, toggleOffboardingTask } from "@/server/services/offboarding";
import {
    completePerformanceReview,
    createGoal,
    createPerformanceCycle,
    getMyPerformance,
    saveSelfReview,
    submitSelfReview,
    updateGoal,
} from "@/server/services/performance";

let fx: OrgFixture;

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

describe("helpdesk", () => {
    it("lets an employee create and view their own ticket, but not others", async () => {
        const worker = await person({ firstName: "Wes" });
        const other = await person({ firstName: "Oli" });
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

        await expect(getHelpdeskTicket({ actor: other.actor, ticketId: ticket.id })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });

    it("lets helpdesk staff assign and resolve tickets", async () => {
        const worker = await person({ firstName: "Wes" });
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const ticket = await createHelpdeskTicket({
            actor: worker.actor,
            input: {
                category: "HR",
                title: "Letter of employment",
                description: "Need a letter for bank",
                priority: "MEDIUM",
            },
        });

        const assigned = await assignHelpdeskTicket({
            actor: hr.actor,
            input: { ticketId: ticket.id, assignToSelf: true },
        });
        expect(assigned.assigneeUserId).toBe(hr.user.id);
        expect(assigned.status).toBe("IN_PROGRESS");

        const resolved = await updateHelpdeskTicketStatus({
            actor: hr.actor,
            input: {
                ticketId: ticket.id,
                status: "RESOLVED",
                resolutionNote: "Letter emailed.",
            },
        });
        expect(resolved.status).toBe("RESOLVED");

        const queue = await listManageHelpdeskTickets({ actor: hr.actor, filter: {} });
        expect(queue.items.some((item) => item.id === ticket.id)).toBe(true);
    });
});

describe("assets", () => {
    it("enforces one open assignment per asset and restores AVAILABLE on return", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        const other = await person({ firstName: "Oli" });

        const asset = await createAsset({
            actor: hr.actor,
            input: {
                assetTag: "GZ-LTP-100",
                name: "Test Laptop",
                category: "LAPTOP",
                serialNumber: null,
                notes: null,
                status: "AVAILABLE",
            },
        });

        const assignment = await assignAsset({
            actor: hr.actor,
            input: { assetId: asset.id, employeeId: worker.employee.id },
        });

        await expect(
            assignAsset({
                actor: hr.actor,
                input: { assetId: asset.id, employeeId: other.employee.id },
            }),
        ).rejects.toBeInstanceOf(ConflictError);

        const mine = await listMyAssets({ actor: worker.actor, filter: { currentOnly: true } });
        expect(mine.items).toHaveLength(1);
        expect(mine.items[0]?.assetId).toBe(asset.id);

        await returnAsset({
            actor: hr.actor,
            input: { assignmentId: assignment.assignmentId, conditionNote: "Good" },
        });

        const again = await assignAsset({
            actor: hr.actor,
            input: { assetId: asset.id, employeeId: other.employee.id },
        });
        expect(again.employeeId).toBe(other.employee.id);
    });
});

describe("performance", () => {
    it("supports goal progress, self-review submit, and denies self manager feedback", async () => {
        const worker = await person({ firstName: "Wes" });
        const manager = await person({ firstName: "Maya" }, ["EMPLOYEE", "MANAGER"]);
        await updateEmployeeRow(worker.employee.id, { managerId: manager.employee.id });

        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const cycle = await createPerformanceCycle({
            actor: hr.actor,
            input: { label: "2026 Q4", year: 2026, quarter: 4 },
        });

        const goal = await createGoal({
            actor: worker.actor,
            input: { cycleId: cycle.id, title: "Ship feature", description: null },
        });
        const updated = await updateGoal({
            actor: worker.actor,
            input: { goalId: goal.id, progress: 50, status: "IN_PROGRESS" },
        });
        expect(updated.progress).toBe(50);

        await saveSelfReview({
            actor: worker.actor,
            input: { cycleId: cycle.id, selfReview: "Halfway there." },
        });
        const submitted = await submitSelfReview({
            actor: worker.actor,
            input: { cycleId: cycle.id },
        });
        expect(submitted.status).toBe("SUBMITTED");

        const mine = await getMyPerformance({ actor: worker.actor, filter: { cycleId: cycle.id } });
        expect(mine.goals).toHaveLength(1);
        expect(mine.review?.status).toBe("SUBMITTED");

        await expect(
            completePerformanceReview({
                actor: worker.actor,
                input: { reviewId: submitted.id, managerFeedback: "Self approve" },
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);

        const completed = await completePerformanceReview({
            actor: manager.actor,
            input: { reviewId: submitted.id, managerFeedback: "Solid progress." },
        });
        expect(completed.status).toBe("COMPLETED");
    });
});

describe("offboarding", () => {
    it("completing the case marks the employee EXITED", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });

        const started = await initiateOffboarding({
            actor: hr.actor,
            input: {
                employeeId: worker.employee.id,
                lastWorkingDate: "2026-12-31",
                reason: "Resignation",
            },
        });
        expect(started.case.status).toBe("IN_PROGRESS");
        expect(started.tasks.length).toBeGreaterThanOrEqual(5);

        for (const task of started.tasks) {
            await toggleOffboardingTask({
                actor: hr.actor,
                input: { taskId: task.id, isDone: true },
            });
        }

        await completeOffboarding({
            actor: hr.actor,
            input: { caseId: started.case.id, force: false },
        });

        const exited = await findEmployeeById(worker.employee.id);
        expect(exited?.status).toBe("EXITED");
        expect(exited?.exitDate).toBe("2026-12-31");
    });
});
