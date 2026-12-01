import { describe, expect, it } from "vitest";
import { formatEmployeeCode, getEmployeeFullName } from "@/features/employees/constants";
import { createEmployeeSchema, listDirectorySchema, updateEmployeeSchema } from "@/features/employees/schemas";

const valid = {
    firstName: "  Geoff ",
    lastName: "Finny",
    workEmail: "  Geoff.Finny@Geneza.Test ",
    dateOfJoining: "2026-01-12",
    employmentType: "FULL_TIME",
    departmentId: "11111111-1111-4111-8111-111111111111",
    designationId: "22222222-2222-4222-8222-222222222222",
};

describe("employee codes and names", () => {
    it("formats GS-XXXX codes and keeps growing past four digits", () => {
        expect(formatEmployeeCode(1)).toBe("GS-0001");
        expect(formatEmployeeCode(42)).toBe("GS-0042");
        expect(formatEmployeeCode(12345)).toBe("GS-12345");
    });

    it("builds a display name when there is no last name", () => {
        expect(getEmployeeFullName({ firstName: "Sachin", lastName: null })).toBe("Sachin");
        expect(getEmployeeFullName({ firstName: "Anand", lastName: "Mani" })).toBe("Anand Mani");
    });
});

describe("createEmployeeSchema", () => {
    it("trims and lowercases, defaults to creating a login, and nulls blank optionals", () => {
        const parsed = createEmployeeSchema.parse({ ...valid, phone: "", managerId: undefined });
        expect(parsed.firstName).toBe("Geoff");
        expect(parsed.workEmail).toBe("geoff.finny@geneza.test");
        expect(parsed.createLogin).toBe(true);
        expect(parsed.phone).toBeNull();
        expect(parsed.managerId).toBeNull();
    });

    it.each([
        ["a missing first name", { firstName: " " }],
        ["an invalid email", { workEmail: "not-an-email" }],
        ["an impossible date", { dateOfJoining: "2026-02-30" }],
        ["a non-ISO date", { dateOfJoining: "12/01/2026" }],
        ["an unknown employment type", { employmentType: "FREELANCE" }],
        ["a department that is not an id", { departmentId: "" }],
        ["a future date of birth", { dateOfBirth: "2999-01-01" }],
        ["a malformed phone number", { phone: "call me" }],
    ])("rejects %s", (_label, change) => {
        expect(createEmployeeSchema.safeParse({ ...valid, ...change }).success).toBe(false);
    });

    it("cannot be used to smuggle roles or an employee code", () => {
        const parsed = createEmployeeSchema.parse({ ...valid, roles: ["SUPER_ADMIN"], employeeCode: "GS-9999" });
        expect(parsed).not.toHaveProperty("roles");
        expect(parsed).not.toHaveProperty("employeeCode");
    });
});

describe("updateEmployeeSchema", () => {
    it("requires an employee id and a valid status", () => {
        const base = { ...valid, employeeId: "33333333-3333-4333-8333-333333333333", status: "ACTIVE" };
        expect(updateEmployeeSchema.safeParse(base).success).toBe(true);
        expect(updateEmployeeSchema.safeParse({ ...base, employeeId: "x" }).success).toBe(false);
        expect(updateEmployeeSchema.safeParse({ ...base, status: "FIRED" }).success).toBe(false);
    });

    it("does not allow changing the work email through an update", () => {
        const parsed = updateEmployeeSchema.parse({
            ...valid,
            employeeId: "33333333-3333-4333-8333-333333333333",
            status: "ACTIVE",
            workEmail: "other@geneza.test",
        });
        expect(parsed).not.toHaveProperty("workEmail");
    });
});

describe("listDirectorySchema", () => {
    it("accepts the documented filters and rejects junk", () => {
        expect(
            listDirectorySchema.safeParse({ page: 2, search: "ana", status: "ACTIVE", accessibleOnly: true }).success,
        ).toBe(true);
        expect(listDirectorySchema.safeParse({ page: 0 }).success).toBe(false);
        expect(listDirectorySchema.safeParse({ status: "NOPE" }).success).toBe(false);
        expect(listDirectorySchema.safeParse({ departmentId: "not-a-uuid" }).success).toBe(false);
    });
});
