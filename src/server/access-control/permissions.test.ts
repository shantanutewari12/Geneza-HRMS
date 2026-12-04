import { describe, expect, it } from "vitest";
import { USER_ROLES } from "@/features/auth/constants";
import {
    getPermissionsForRoles,
    hasAnyPermission,
    hasPermission,
    PERMISSIONS,
    ROLE_PERMISSIONS,
} from "@/server/access-control/permissions";

describe("role permission matrix", () => {
    it("defines permissions for every role", () => {
        for (const role of USER_ROLES) expect(ROLE_PERMISSIONS[role]).toBeDefined();
    });

    it("only references known permissions", () => {
        const known = new Set<string>(PERMISSIONS);
        for (const role of USER_ROLES) {
            for (const permission of ROLE_PERMISSIONS[role]) expect(known.has(permission)).toBe(true);
        }
    });

    it("gives every user self-service permissions through the implied EMPLOYEE role", () => {
        const permissions = getPermissionsForRoles(["PAYROLL_ADMIN"]);
        expect(permissions.has("attendance:punch")).toBe(true);
        expect(permissions.has("payroll:view:self")).toBe(true);
    });

    it("keeps HR and payroll responsibilities separate", () => {
        const hr = getPermissionsForRoles(["HR"]);
        const payroll = getPermissionsForRoles(["PAYROLL_ADMIN"]);
        expect(hr.has("payroll:view:all")).toBe(false);
        expect(hr.has("payroll:manage")).toBe(false);
        expect(hr.has("payroll:publish")).toBe(false);
        expect(payroll.has("payroll:publish")).toBe(true);
        expect(payroll.has("employee:manage")).toBe(false);
        expect(payroll.has("employee:view:sensitive")).toBe(false);
    });

    it("does not let SUPER_ADMIN read salary data without an explicit payroll role", () => {
        const admin = getPermissionsForRoles(["SUPER_ADMIN"]);
        expect(admin.has("payroll:view:all")).toBe(false);
        expect(admin.has("role:manage")).toBe(true);
        expect(admin.has("audit:view")).toBe(true);
    });

    it("restricts access management to SUPER_ADMIN", () => {
        for (const role of USER_ROLES.filter((r) => r !== "SUPER_ADMIN")) {
            const permissions = getPermissionsForRoles([role]);
            expect(permissions.has("role:manage")).toBe(false);
            expect(permissions.has("user:manage")).toBe(false);
            expect(permissions.has("audit:view")).toBe(false);
        }
    });

    it("defines exactly the seven company roles", () => {
        expect([...USER_ROLES].sort()).toEqual(
            ["CTO", "EMPLOYEE", "HR", "MANAGER", "PAYROLL_ADMIN", "SUPER_ADMIN", "TEAM_LEAD"].sort(),
        );
    });

    it("gives the HOD / Manager role both team and department scope, but never company-wide approval", () => {
        const manager = getPermissionsForRoles(["MANAGER"]);
        for (const permission of [
            "leave:approve:team",
            "leave:approve:department",
            "employee:view:department",
        ] as const) {
            expect(manager.has(permission)).toBe(true);
        }
        expect(manager.has("leave:approve:all")).toBe(false);
        expect(manager.has("employee:manage")).toBe(false);
        expect(manager.has("employee:view:sensitive")).toBe(false);
    });

    it("lets the CTO see everyone and approve for direct reports, without HR, payroll or admin powers", () => {
        const cto = getPermissionsForRoles(["CTO"]);
        expect(cto.has("employee:view:all")).toBe(true);
        expect(cto.has("attendance:view:all")).toBe(true);
        expect(cto.has("leave:approve:team")).toBe(true);
        expect(cto.has("leave:approve:all")).toBe(false);
        expect(cto.has("report:view:all")).toBe(true);
        for (const denied of [
            "employee:manage",
            "employee:view:sensitive",
            "payroll:view:all",
            "user:manage",
        ] as const) {
            expect(cto.has(denied)).toBe(false);
        }
    });

    it("lets every signed-in role use the company directory but only HR and admins manage departments", () => {
        for (const role of USER_ROLES) expect(getPermissionsForRoles([role]).has("directory:view")).toBe(true);
        expect(getPermissionsForRoles(["HR"]).has("department:manage")).toBe(true);
        expect(getPermissionsForRoles(["SUPER_ADMIN"]).has("department:manage")).toBe(true);
        expect(getPermissionsForRoles(["MANAGER"]).has("department:manage")).toBe(false);
    });

    it("scopes approvals: manager=team+department, team lead=delegated, none for employees", () => {
        expect(getPermissionsForRoles(["TEAM_LEAD"]).has("leave:approve:delegated")).toBe(true);
        expect(getPermissionsForRoles(["TEAM_LEAD"]).has("leave:approve:team")).toBe(false);
        const employee = getPermissionsForRoles(["EMPLOYEE"]);
        expect([...employee].filter((p) => p.includes(":approve:"))).toEqual([]);
    });

    it("never grants an employee anyone else's data", () => {
        const employee = getPermissionsForRoles(["EMPLOYEE"]);
        const wide = [...employee].filter((p) => /:(team|department|all|delegated)$/.test(p));
        expect(wide).toEqual([]);
    });

    it("grants phase 10 self-service and HR manage permissions", () => {
        const employee = getPermissionsForRoles(["EMPLOYEE"]);
        expect(employee.has("helpdesk:create")).toBe(true);
        expect(employee.has("asset:view:self")).toBe(true);
        expect(employee.has("performance:view:self")).toBe(true);
        expect(employee.has("helpdesk:manage")).toBe(false);
        expect(employee.has("performance:manage")).toBe(false);

        const hr = getPermissionsForRoles(["HR"]);
        expect(hr.has("helpdesk:manage")).toBe(true);
        expect(hr.has("asset:manage")).toBe(true);
        expect(hr.has("performance:manage")).toBe(true);
    });

    it("grants phase 11 AI ask to every employee and manage-documents to HR / super admin", () => {
        for (const role of USER_ROLES) {
            expect(getPermissionsForRoles([role]).has("ai:ask")).toBe(true);
        }
        expect(getPermissionsForRoles(["EMPLOYEE"]).has("ai:manage-documents")).toBe(false);
        expect(getPermissionsForRoles(["HR"]).has("ai:manage-documents")).toBe(true);
        expect(getPermissionsForRoles(["SUPER_ADMIN"]).has("ai:manage-documents")).toBe(true);
    });
});

describe("hasPermission", () => {
    it("checks the union of all the subject's roles", () => {
        const subject = { roles: ["EMPLOYEE", "MANAGER"] as const };
        expect(hasPermission(subject, "leave:approve:team")).toBe(true);
        expect(hasPermission(subject, "payroll:manage")).toBe(false);
    });

    it("treats a subject with no roles as having the implied employee permissions only", () => {
        expect(hasPermission({ roles: [] }, "attendance:punch")).toBe(true);
        expect(hasPermission({ roles: [] }, "employee:manage")).toBe(false);
    });

    it("hasAnyPermission is true when at least one matches", () => {
        const subject = { roles: ["HR"] as const };
        expect(hasAnyPermission(subject, ["payroll:manage", "employee:manage"])).toBe(true);
        expect(hasAnyPermission(subject, ["payroll:manage", "payroll:publish"])).toBe(false);
        expect(hasAnyPermission(subject, [])).toBe(false);
    });
});
