import { describe, expect, it } from "vitest";
import type { UserRole } from "@/features/auth/constants";
import {
    canAccessEmployee,
    resolveEmployeeScope,
    type AccessSubject,
    type EmployeeTarget,
} from "@/server/access-control/employee-scope";

const subject = (overrides: Partial<AccessSubject> & { roles: UserRole[] }): AccessSubject => ({
    userId: "user-me",
    employeeId: "emp-me",
    headedDepartmentIds: [],
    authorisedDepartmentIds: [],
    ...overrides,
});

const target = (overrides: Partial<EmployeeTarget> = {}): EmployeeTarget => ({
    employeeId: "emp-other",
    departmentId: "dept-eng",
    managerId: null,
    teamLeadId: null,
    ...overrides,
});

describe("canAccessEmployee: view", () => {
    it("lets an employee view only themselves (no IDOR by changing the id)", () => {
        const me = subject({ roles: ["EMPLOYEE"] });
        expect(canAccessEmployee(me, target({ employeeId: "emp-me" }), "attendance", "view")).toBe(true);
        expect(canAccessEmployee(me, target({ employeeId: "emp-other" }), "attendance", "view")).toBe(false);
        expect(canAccessEmployee(me, target({ employeeId: "emp-other", managerId: "emp-me" }), "leave", "view")).toBe(
            false,
        );
    });

    it("denies everything when the user has no employee record linked", () => {
        const me = subject({ roles: ["EMPLOYEE"], employeeId: null });
        expect(canAccessEmployee(me, target({ employeeId: "emp-me" }), "attendance", "view")).toBe(false);
    });

    it("lets a manager view only assigned reports", () => {
        const me = subject({ roles: ["MANAGER"] });
        expect(canAccessEmployee(me, target({ managerId: "emp-me" }), "attendance", "view")).toBe(true);
        expect(canAccessEmployee(me, target({ managerId: "someone-else" }), "attendance", "view")).toBe(false);
        expect(canAccessEmployee(me, target(), "attendance", "view")).toBe(false);
    });

    it("lets a team lead view the people they lead", () => {
        const me = subject({ roles: ["TEAM_LEAD"] });
        expect(canAccessEmployee(me, target({ teamLeadId: "emp-me" }), "timesheet", "view")).toBe(true);
        expect(canAccessEmployee(me, target({ teamLeadId: "x" }), "timesheet", "view")).toBe(false);
    });

    it("limits a HOD / Manager to the departments they head", () => {
        const me = subject({ roles: ["MANAGER"], headedDepartmentIds: ["dept-eng"] });
        expect(canAccessEmployee(me, target({ departmentId: "dept-eng" }), "leave", "view")).toBe(true);
        expect(canAccessEmployee(me, target({ departmentId: "dept-sales" }), "leave", "view")).toBe(false);
        expect(canAccessEmployee(me, target({ departmentId: null }), "leave", "view")).toBe(false);
    });

    it("extends a HOD / Manager to explicitly authorised departments", () => {
        const me = subject({
            roles: ["MANAGER"],
            headedDepartmentIds: ["dept-eng"],
            authorisedDepartmentIds: ["dept-sales"],
        });
        expect(canAccessEmployee(me, target({ departmentId: "dept-sales" }), "leave", "view")).toBe(true);
    });

    it("lets HR view everyone but payroll admin cannot view HR-domain attendance/leave", () => {
        const hr = subject({ roles: ["HR"] });
        const payroll = subject({ roles: ["PAYROLL_ADMIN"] });
        expect(canAccessEmployee(hr, target(), "attendance", "view")).toBe(true);
        expect(canAccessEmployee(hr, target(), "leave", "view")).toBe(true);
        expect(canAccessEmployee(payroll, target(), "attendance", "view")).toBe(false);
        expect(canAccessEmployee(payroll, target(), "leave", "view")).toBe(false);
    });

    it("grants nothing based on a role the user does not hold", () => {
        const me = subject({ roles: ["EMPLOYEE"], headedDepartmentIds: ["dept-eng"] });
        expect(canAccessEmployee(me, target({ departmentId: "dept-eng" }), "leave", "view")).toBe(false);
    });
});

describe("canAccessEmployee: approve", () => {
    it("lets a manager approve for their reports only", () => {
        const me = subject({ roles: ["MANAGER"] });
        expect(canAccessEmployee(me, target({ managerId: "emp-me" }), "leave", "approve")).toBe(true);
        expect(canAccessEmployee(me, target({ managerId: "other" }), "leave", "approve")).toBe(false);
    });

    it("never lets anyone approve their own request, whatever their role", () => {
        for (const role of ["MANAGER", "CTO", "HR", "SUPER_ADMIN", "TEAM_LEAD"] as UserRole[]) {
            const me = subject({ roles: [role], headedDepartmentIds: ["dept-eng"] });
            const own = target({ employeeId: "emp-me", managerId: "emp-me", teamLeadId: "emp-me" });
            expect(canAccessEmployee(me, own, "leave", "approve")).toBe(false);
        }
    });

    it("limits a team lead to delegated approvals for the people they lead", () => {
        const me = subject({ roles: ["TEAM_LEAD"] });
        expect(canAccessEmployee(me, target({ teamLeadId: "emp-me" }), "leave", "approve")).toBe(true);
        expect(canAccessEmployee(me, target({ managerId: "emp-me" }), "leave", "approve")).toBe(false);
    });

    it("lets HR approve for anyone else (override)", () => {
        const hr = subject({ roles: ["HR"] });
        expect(canAccessEmployee(hr, target(), "leave", "approve")).toBe(true);
    });

    it("does not let an employee approve anything", () => {
        const me = subject({ roles: ["EMPLOYEE"] });
        expect(canAccessEmployee(me, target({ managerId: "emp-me" }), "leave", "approve")).toBe(false);
    });
});

describe("resolveEmployeeScope", () => {
    it("describes what a list query may return so the DataStore can filter in SQL", () => {
        expect(resolveEmployeeScope(subject({ roles: ["EMPLOYEE"] }), "attendance", "view")).toEqual({
            all: false,
            selfEmployeeId: "emp-me",
            managedBy: null,
            ledBy: null,
            departmentIds: [],
        });
        expect(resolveEmployeeScope(subject({ roles: ["HR"] }), "attendance", "view").all).toBe(true);
        expect(resolveEmployeeScope(subject({ roles: ["MANAGER"] }), "attendance", "view").managedBy).toBe("emp-me");
        expect(
            resolveEmployeeScope(
                subject({ roles: ["MANAGER"], headedDepartmentIds: ["a"], authorisedDepartmentIds: ["b", "a"] }),
                "leave",
                "view",
            ).departmentIds.sort(),
        ).toEqual(["a", "b"]);
    });

    it("limits payroll admins to their own leave data (they are employees too)", () => {
        expect(resolveEmployeeScope(subject({ roles: ["PAYROLL_ADMIN"] }), "leave", "view")).toEqual({
            all: false,
            selfEmployeeId: "emp-me",
            managedBy: null,
            ledBy: null,
            departmentIds: [],
        });
    });

    it("returns an empty scope when nothing can be approved", () => {
        expect(resolveEmployeeScope(subject({ roles: ["EMPLOYEE"] }), "leave", "approve")).toEqual({
            all: false,
            selfEmployeeId: null,
            managedBy: null,
            ledBy: null,
            departmentIds: [],
        });
    });
});

describe("CTO scope", () => {
    it("views every employee but approves only for direct reports", () => {
        const cto = subject({ roles: ["CTO"] });
        expect(canAccessEmployee(cto, target({ managerId: "someone-else" }), "attendance", "view")).toBe(true);
        expect(canAccessEmployee(cto, target({ managerId: "emp-me" }), "leave", "approve")).toBe(true);
        expect(canAccessEmployee(cto, target({ managerId: "someone-else" }), "leave", "approve")).toBe(false);
    });
});

describe("CTO scope", () => {
    it("views every employee but approves only for direct reports", () => {
        const cto = subject({ roles: ["CTO"] });
        expect(canAccessEmployee(cto, target({ managerId: "someone-else" }), "attendance", "view")).toBe(true);
        expect(canAccessEmployee(cto, target({ managerId: "emp-me" }), "leave", "approve")).toBe(true);
        expect(canAccessEmployee(cto, target({ managerId: "someone-else" }), "leave", "approve")).toBe(false);
    });
});
