import {
    Building2Icon,
    HistoryIcon,
    LayoutDashboardIcon,
    NetworkIcon,
    UserRoundIcon,
    UsersIcon,
    UsersRoundIcon,
    type LucideIcon,
} from "lucide-react";
import type { PermissionType } from "@/server/access-control/permissions";

export type NavItem = {
    title: string;
    href: string;
    icon: LucideIcon;
    /** Any-of. Omit to show the item to every signed-in user. This only hides links; the server enforces access. */
    permission?: PermissionType | readonly PermissionType[];
};
export type NavSection = { label: string; items: NavItem[] };

/** Sidebar navigation. Modules are added here as they are built so the menu never links to a missing page. */
export const navSections: NavSection[] = [
    {
        label: "Overview",
        items: [{ title: "Dashboard", href: "/", icon: LayoutDashboardIcon }],
    },
    {
        label: "People",
        items: [
            { title: "Employees", href: "/employees", icon: UsersRoundIcon, permission: "directory:view" },
            { title: "Org chart", href: "/org-chart", icon: NetworkIcon, permission: "directory:view" },
            { title: "My profile", href: "/profile", icon: UserRoundIcon, permission: "employee:view:self" },
        ],
    },
    {
        label: "Administration",
        items: [
            {
                title: "Departments",
                href: "/admin/organization",
                icon: Building2Icon,
                permission: "department:manage",
            },
            { title: "Users & roles", href: "/admin/users", icon: UsersIcon, permission: "user:manage" },
            { title: "Audit logs", href: "/admin/audit-logs", icon: HistoryIcon, permission: "audit:view" },
        ],
    },
];

export function filterNavSections(sections: NavSection[], granted: readonly PermissionType[]): NavSection[] {
    const grantedSet = new Set(granted);
    const isVisible = (item: NavItem) => {
        if (!item.permission) return true;
        const required = Array.isArray(item.permission) ? item.permission : [item.permission];
        return required.some((permission: PermissionType) => grantedSet.has(permission));
    };
    return sections
        .map((section) => ({ ...section, items: section.items.filter(isVisible) }))
        .filter((section) => section.items.length > 0);
}

export function isNavItemActive(pathname: string, href: string): boolean {
    return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
