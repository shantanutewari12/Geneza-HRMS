import { describe, expect, it } from "vitest";
import { buildBreadcrumbs } from "@/components/layout/app-breadcrumbs";
import { isNavItemActive } from "@/components/layout/nav-config";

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
