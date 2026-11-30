import { describe, expect, it } from "vitest";
import { buildBreadcrumbs } from "@/components/layout/app-breadcrumbs";
import { filterNavSections, isNavItemActive, type NavSection } from "@/components/layout/nav-config";
import { getPermissionsForRoles } from "@/server/access-control/permissions";

describe("buildBreadcrumbs", () => {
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
