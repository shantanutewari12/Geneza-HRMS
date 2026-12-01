import type { UserRole } from "@/features/auth/constants";
import { createEmployeeSchema, type CreateEmployeeInput } from "@/features/employees/schemas";
import { buildActor } from "@/server/access-control/actor";
import { insertDepartment, insertDesignation } from "@/server/database/data-store/organization";
import { createEmployee } from "@/server/services/employee-admin";

export async function createOrgFixture() {
    const engineering = await insertDepartment({ name: "Engineering", code: "ENG" });
    const humanResources = await insertDepartment({ name: "Human Resources", code: "HRD" });
    const developer = await insertDesignation({ name: "Software Engineer" });
    const lead = await insertDesignation({ name: "Team Lead" });
    return { engineering, humanResources, developer, lead };
}

export type OrgFixture = Awaited<ReturnType<typeof createOrgFixture>>;

/** Valid create-employee input with sensible defaults; override only what the test cares about. */
export function employeeInput(fixture: OrgFixture, overrides: Partial<CreateEmployeeInput> = {}) {
    return createEmployeeSchema.parse({
        firstName: "Test",
        lastName: "Person",
        workEmail: `person.${Math.random().toString(36).slice(2, 10)}@geneza.test`,
        dateOfJoining: "2026-01-12",
        employmentType: "FULL_TIME",
        departmentId: fixture.engineering.id,
        designationId: fixture.developer.id,
        createLogin: false,
        ...overrides,
    });
}

export async function addEmployee(
    fixture: OrgFixture,
    overrides: Partial<CreateEmployeeInput> = {},
    actorUserId: string | null = null,
) {
    return createEmployee({ actorUserId, input: employeeInput(fixture, overrides) });
}

/** The signed-in caller as the app would resolve them for a given employee record. */
export function actorFor(
    employee: { id: string; userId?: string | null; firstName: string },
    roles: UserRole[] = [],
    headedDepartmentIds: string[] = [],
) {
    return buildActor({
        userId: employee.userId ?? `user-of-${employee.id}`,
        email: `${employee.firstName.toLowerCase()}@geneza.test`,
        name: employee.firstName,
        roles,
        mustChangePassword: false,
        employeeId: employee.id,
        headedDepartmentIds,
    });
}
