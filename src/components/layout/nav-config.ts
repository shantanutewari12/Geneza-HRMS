import { LayoutDashboardIcon, type LucideIcon } from "lucide-react";

export type NavItem = { title: string; href: string; icon: LucideIcon };
export type NavSection = { label: string; items: NavItem[] };

/**
 * Sidebar navigation. Modules are added here as they are built so the menu never links to a missing page.
 * Phase 2 adds per-item permission requirements for role-aware navigation.
 */
export const navSections: NavSection[] = [
    {
        label: "Overview",
        items: [{ title: "Dashboard", href: "/", icon: LayoutDashboardIcon }],
    },
];

export function isNavItemActive(pathname: string, href: string): boolean {
    return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
