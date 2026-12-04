import { describe, expect, it } from "vitest";
import { buildBreadcrumbs } from "@/components/layout/app-breadcrumbs";
import {
    filterNavSections,
    findActiveNavHref,
    isNavItemActive,
    navSections,
    type NavSection,
} from "@/components/layout/nav-config";
import { getPermissionsForRoles } from "@/server/access-control/permissions";

describe("buildBreadcrumbs", () => {
    it("labels record ids as Details instead of showing the raw uuid", () => {
        expect(buildBreadcrumbs("/employees/8669ddba-b248-4d57-9f1a-0c5b6b1d2e3f")).toEqual([
            { label: "Dashboard", href: "/" },
            { label: "Employees", href: "/employees" },
            { label: "Details", href: "/employees/8669ddba-b248-4d57-9f1a-0c5b6b1d2e3f" },
        ]);
    });

    it("always starts at the dashboard", () => {
        expect(buildBreadcrumbs("/")).toEqual([{ label: "Dashboard", href: "/" }]);
    });

    it("builds cumulative hrefs and humanised labels", () => {
        expect(buildBreadcrumbs("/leave-requests/new")).toEqual([
            { label: "Dashboard", href: "/" },
            { label: "Leave requests", href: "/leave-requests" },
            { label: "New", href: "/leave-requests/new" },
        ]);
    });
});

describe("isNavItemActive", () => {
    it("matches the root only exactly", () => {
        expect(isNavItemActive("/", "/")).toBe(true);
        expect(isNavItemActive("/employees", "/")).toBe(false);
    });

    it("matches nested routes but not look-alike prefixes", () => {
        expect(isNavItemActive("/employees/42", "/employees")).toBe(true);
        expect(isNavItemActive("/employees-archive", "/employees")).toBe(false);
    });
});

describe("findActiveNavHref", () => {
    const hrefs = [
        { href: "/" },
        { href: "/attendance" },
        { href: "/attendance/team", activeFor: ["/attendance/employee"] },
        { href: "/attendance/manage" },
    ];

    it("highlights only the most specific menu item for a nested route", () => {
        expect(findActiveNavHref("/attendance", hrefs)).toBe("/attendance");
        expect(findActiveNavHref("/attendance/team", hrefs)).toBe("/attendance/team");
        expect(findActiveNavHref("/attendance/employee/42", hrefs)).toBe("/attendance/team");
        expect(findActiveNavHref("/", hrefs)).toBe("/");
    });

    it("returns null when nothing matches", () => {
        expect(findActiveNavHref("/somewhere-else", [{ href: "/attendance" }])).toBeNull();
    });
});

describe("filterNavSections (role-aware navigation)", () => {
    const Icon = (() => null) as unknown as NavSection["items"][number]["icon"];
    const sections: NavSection[] = [
        { label: "General", items: [{ title: "Dashboard", href: "/", icon: Icon }] },
        {
            label: "Admin",
            items: [
                { title: "Users", href: "/admin/users", icon: Icon, permission: "user:manage" },
                {
                    title: "Audit",
                    href: "/admin/audit-logs",
                    icon: Icon,
                    permission: ["audit:view", "system:configure"],
                },
            ],
        },
    ];
    const titles = (result: NavSection[]) => result.flatMap((section) => section.items.map((item) => item.title));

    it("shows only unrestricted items to employees and drops empty sections", () => {
        const result = filterNavSections(sections, [...getPermissionsForRoles(["EMPLOYEE"])]);
        expect(titles(result)).toEqual(["Dashboard"]);
        expect(result.map((section) => section.label)).toEqual(["General"]);
    });

    it("shows admin items to a super admin, honouring any-of permissions", () => {
        const result = filterNavSections(sections, [...getPermissionsForRoles(["SUPER_ADMIN"])]);
        expect(titles(result)).toEqual(["Dashboard", "Users", "Audit"]);
    });
});

describe("navigation per company role", () => {
    const visible = (role: Parameters<typeof getPermissionsForRoles>[0][number]) =>
        filterNavSections(navSections, [...getPermissionsForRoles([role])]).flatMap((section) =>
            section.items.map((item) => item.title),
        );

    it("gives every role the people directory, org chart and own profile", () => {
        for (const role of ["EMPLOYEE", "TEAM_LEAD", "MANAGER", "CTO", "PAYROLL_ADMIN", "HR", "SUPER_ADMIN"] as const) {
            expect(visible(role)).toEqual(
                expect.arrayContaining(["Dashboard", "Employees", "Org chart", "My profile"]),
            );
        }
    });

    it("shows administration only to those who can use it", () => {
        expect(visible("EMPLOYEE")).not.toContain("Departments");
        expect(visible("MANAGER")).not.toContain("Departments");
        expect(visible("CTO")).not.toContain("Users & roles");
        expect(visible("HR")).toContain("Departments");
        expect(visible("HR")).not.toContain("Users & roles");
        expect(visible("SUPER_ADMIN")).toEqual(expect.arrayContaining(["Departments", "Users & roles", "Audit logs"]));
    });
});

describe("payroll navigation per role", () => {
    const visible = (role: Parameters<typeof getPermissionsForRoles>[0][number]) =>
        filterNavSections(navSections, [...getPermissionsForRoles([role])]).flatMap((section) =>
            section.items.map((item) => item.title),
        );

    it("shows my payslips to every employee and payroll admin only to PAYROLL_ADMIN", () => {
        for (const role of ["EMPLOYEE", "TEAM_LEAD", "MANAGER", "CTO", "PAYROLL_ADMIN", "HR", "SUPER_ADMIN"] as const) {
            expect(visible(role)).toContain("My payslips");
        }
        expect(visible("PAYROLL_ADMIN")).toContain("Payroll admin");
        for (const role of ["EMPLOYEE", "HR", "SUPER_ADMIN", "MANAGER", "CTO"] as const) {
            expect(visible(role)).not.toContain("Payroll admin");
        }
    });
});

describe("self-service navigation per role", () => {
    const visible = (role: Parameters<typeof getPermissionsForRoles>[0][number]) =>
        filterNavSections(navSections, [...getPermissionsForRoles([role])]).flatMap((section) =>
            section.items.map((item) => item.title),
        );

    it("shows digital ID, documents, announcements and calendar to every employee (Ask AI is floating, not nav)", () => {
        for (const role of ["EMPLOYEE", "TEAM_LEAD", "MANAGER", "CTO", "PAYROLL_ADMIN", "HR", "SUPER_ADMIN"] as const) {
            expect(visible(role)).toEqual(
                expect.arrayContaining([
                    "Digital ID",
                    "Documents",
                    "Announcements",
                    "Calendar",
                    "Profile requests",
                ]),
            );
            expect(visible(role)).not.toContain("Ask AI");
        }
    });

    it("shows announcement admin to HR/super admin and profile-request review to HR only", () => {
        expect(visible("HR")).toEqual(expect.arrayContaining(["Manage announcements", "Review profile changes"]));
        expect(visible("SUPER_ADMIN")).toContain("Manage announcements");
        expect(visible("SUPER_ADMIN")).not.toContain("Review profile changes");
        for (const role of ["EMPLOYEE", "TEAM_LEAD", "MANAGER", "CTO", "PAYROLL_ADMIN"] as const) {
            expect(visible(role)).not.toContain("Manage announcements");
            expect(visible(role)).not.toContain("Review profile changes");
        }
    });

    it("shows AI policy library only to HR and super admin", () => {
        expect(visible("HR")).toContain("AI policy library");
        expect(visible("SUPER_ADMIN")).toContain("AI policy library");
        for (const role of ["EMPLOYEE", "TEAM_LEAD", "MANAGER", "CTO", "PAYROLL_ADMIN"] as const) {
            expect(visible(role)).not.toContain("AI policy library");
        }
    });
});

describe("phase 10 workplace navigation per role", () => {
    const visible = (role: Parameters<typeof getPermissionsForRoles>[0][number]) =>
        filterNavSections(navSections, [...getPermissionsForRoles([role])]).flatMap((section) =>
            section.items.map((item) => item.title),
        );

    it("shows helpdesk, assets and performance self-service to every employee", () => {
        for (const role of ["EMPLOYEE", "TEAM_LEAD", "MANAGER", "CTO", "PAYROLL_ADMIN", "HR", "SUPER_ADMIN"] as const) {
            expect(visible(role)).toEqual(
                expect.arrayContaining(["Helpdesk", "My assets", "My performance", "My offboarding"]),
            );
        }
    });

    it("shows manage queues to HR / super admin and team performance to managers", () => {
        expect(visible("HR")).toEqual(
            expect.arrayContaining([
                "Helpdesk queue",
                "Asset inventory",
                "Performance cycles",
                "Offboarding",
                "Team performance",
            ]),
        );
        expect(visible("SUPER_ADMIN")).toEqual(expect.arrayContaining(["Helpdesk queue", "Asset inventory"]));
        expect(visible("MANAGER")).toContain("Team performance");
        expect(visible("EMPLOYEE")).not.toContain("Helpdesk queue");
        expect(visible("EMPLOYEE")).not.toContain("Asset inventory");
        expect(visible("EMPLOYEE")).not.toContain("Performance cycles");
        expect(visible("EMPLOYEE")).not.toContain("Offboarding");
    });
});

describe("manager and HR tools navigation per role", () => {
    const visible = (role: Parameters<typeof getPermissionsForRoles>[0][number]) =>
        filterNavSections(navSections, [...getPermissionsForRoles([role])]).flatMap((section) =>
            section.items.map((item) => item.title),
        );

    it("hides approvals, team and most reports from plain employees", () => {
        expect(visible("EMPLOYEE")).not.toContain("Approvals");
        expect(visible("EMPLOYEE")).not.toContain("Team");
        expect(visible("EMPLOYEE")).not.toContain("Reports");
    });

    it("shows approvals and team to leads and managers, and reports by scope", () => {
        for (const role of ["TEAM_LEAD", "MANAGER", "CTO"] as const) {
            expect(visible(role)).toEqual(expect.arrayContaining(["Approvals", "Team", "Reports"]));
        }
        expect(visible("HR")).toEqual(expect.arrayContaining(["Approvals", "Team", "Reports"]));
        expect(visible("PAYROLL_ADMIN")).toContain("Reports");
        expect(visible("PAYROLL_ADMIN")).not.toContain("Approvals");
        expect(visible("SUPER_ADMIN")).toContain("Reports");
        expect(visible("SUPER_ADMIN")).not.toContain("Approvals");
    });
});

describe("attendance navigation per role", () => {
    const visible = (role: Parameters<typeof getPermissionsForRoles>[0][number]) =>
        filterNavSections(navSections, [...getPermissionsForRoles([role])]).flatMap((section) =>
            section.items.map((item) => item.title),
        );

    it("lets every employee punch, but only leaders see team attendance", () => {
        for (const role of ["EMPLOYEE", "TEAM_LEAD", "MANAGER", "CTO", "PAYROLL_ADMIN", "HR", "SUPER_ADMIN"] as const) {
            expect(visible(role)).toContain("My attendance");
        }
        expect(visible("EMPLOYEE")).not.toContain("Team attendance");
        expect(visible("PAYROLL_ADMIN")).not.toContain("Team attendance");
        for (const role of ["TEAM_LEAD", "MANAGER", "CTO", "HR"] as const) {
            expect(visible(role)).toContain("Team attendance");
        }
    });

    it("shows attendance admin to HR (corrections, holidays) and super admin (holidays) only", () => {
        expect(visible("HR")).toContain("Attendance admin");
        expect(visible("SUPER_ADMIN")).toContain("Attendance admin");
        for (const role of ["EMPLOYEE", "TEAM_LEAD", "MANAGER", "CTO", "PAYROLL_ADMIN"] as const) {
            expect(visible(role)).not.toContain("Attendance admin");
        }
    });
});
