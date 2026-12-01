import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { listDepartments, listDesignations } from "@/server/database/data-store/organization";
import {
    createDepartment,
    createDesignation,
    updateDepartment,
    updateDesignation,
} from "@/server/services/organization-admin";
import { createDepartmentSchema, updateDepartmentSchema } from "@/features/organization/schemas";

let fx: OrgFixture;

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
});

describe("departments", () => {
    it("creates a department with an uppercase code and audits it", async () => {
        const department = await createDepartment({
            actorUserId: null,
            input: createDepartmentSchema.parse({ name: "Finance", code: "fin" }),
        });
        expect(department.code).toBe("FIN");
        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "DEPARTMENT_CREATED" });
        expect(items[0]?.entityId).toBe(department.id);
    });

    it("rejects a duplicate name (case-insensitive) or code", async () => {
        await expect(
            createDepartment({
                actorUserId: null,
                input: createDepartmentSchema.parse({ name: "engineering", code: "XYZ" }),
            }),
        ).rejects.toBeInstanceOf(ConflictError);
        await expect(
            createDepartment({ actorUserId: null, input: createDepartmentSchema.parse({ name: "Ops", code: "eng" }) }),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it("lets a current employee be the head, and shows headcount and head name", async () => {
        const { employee } = await addEmployee(fx, { firstName: "Paul", lastName: null });
        await updateDepartment({
            actorUserId: null,
            input: updateDepartmentSchema.parse({
                departmentId: fx.engineering.id,
                name: "Engineering",
                code: "ENG",
                headEmployeeId: employee.id,
                isActive: true,
            }),
        });
        const engineering = (await listDepartments()).find((department) => department.id === fx.engineering.id);
        expect(engineering?.headName).toBe("Paul");
        expect(engineering?.employeeCount).toBe(1);
    });

    it("rejects an unknown head and an unknown department", async () => {
        const base = { name: "Engineering", code: "ENG", isActive: true };
        await expect(
            updateDepartment({
                actorUserId: null,
                input: updateDepartmentSchema.parse({
                    ...base,
                    departmentId: fx.engineering.id,
                    headEmployeeId: "00000000-0000-4000-8000-000000000000",
                }),
            }),
        ).rejects.toBeInstanceOf(NotFoundError);
        await expect(
            updateDepartment({
                actorUserId: null,
                input: updateDepartmentSchema.parse({
                    ...base,
                    departmentId: "00000000-0000-4000-8000-000000000000",
                }),
            }),
        ).rejects.toBeInstanceOf(NotFoundError);
    });

    it("cannot be deactivated while people still work in it", async () => {
        await addEmployee(fx);
        await expect(
            updateDepartment({
                actorUserId: null,
                input: updateDepartmentSchema.parse({
                    departmentId: fx.engineering.id,
                    name: "Engineering",
                    code: "ENG",
                    isActive: false,
                }),
            }),
        ).rejects.toBeInstanceOf(ConflictError);

        await updateDepartment({
            actorUserId: null,
            input: updateDepartmentSchema.parse({
                departmentId: fx.humanResources.id,
                name: "Human Resources",
                code: "HRD",
                isActive: false,
            }),
        });
        const inactive = (await listDepartments()).find((department) => department.id === fx.humanResources.id);
        expect(inactive?.isActive).toBe(false);
    });
});

describe("designations", () => {
    it("creates, renames and rejects duplicates case-insensitively", async () => {
        const created = await createDesignation({ actorUserId: null, input: { name: "QA Engineer" } });
        await expect(createDesignation({ actorUserId: null, input: { name: "qa engineer" } })).rejects.toBeInstanceOf(
            ConflictError,
        );

        await updateDesignation({
            actorUserId: null,
            input: { designationId: created.id, name: "Quality Engineer", isActive: true },
        });
        expect((await listDesignations()).map((row) => row.name)).toContain("Quality Engineer");
        const { items } = await listAuditLogs({ offset: 0, limit: 10, action: "DESIGNATION_UPDATED" });
        expect(items).toHaveLength(1);
    });

    it("counts the people holding each designation", async () => {
        await addEmployee(fx);
        await addEmployee(fx);
        await addEmployee(fx, { designationId: fx.lead.id });
        const counts = Object.fromEntries((await listDesignations()).map((row) => [row.name, row.employeeCount]));
        expect(counts).toMatchObject({ "Software Engineer": 2, "Team Lead": 1 });
    });

    it("cannot be deactivated while in use", async () => {
        await addEmployee(fx);
        await expect(
            updateDesignation({
                actorUserId: null,
                input: { designationId: fx.developer.id, name: "Software Engineer", isActive: false },
            }),
        ).rejects.toBeInstanceOf(ConflictError);
    });
});
