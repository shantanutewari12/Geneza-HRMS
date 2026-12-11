import {
    Building2Icon,
    CalendarCheckIcon,
    CalendarDaysIcon,
    ClipboardCheckIcon,
    ClipboardListIcon,
    FileTextIcon,
    HeadsetIcon,
    HistoryIcon,
    IdCardIcon,
    InboxIcon,
    LaptopIcon,
    LayoutDashboardIcon,
    LogOutIcon,
    MegaphoneIcon,
    NetworkIcon,
    PieChartIcon,
    TargetIcon,
    TreePalmIcon,
    PlaneIcon,
    SlidersHorizontalIcon,
    UserRoundIcon,
    UsersIcon,
    UsersRoundIcon,
    WalletIcon,
    type LucideIcon,
} from "lucide-react";
import type { PermissionType } from "@/server/access-control/permissions";

export type NavItem = {
    title: string;
    href: string;
    icon: LucideIcon;
    /** Extra path prefixes that should light up this item, e.g. a detail page that belongs to a list page. */
    activeFor?: readonly string[];
    /** Any-of. Omit to show the item to every signed-in user. This only hides links; the server enforces access. */
    permission?: PermissionType | readonly PermissionType[];
    /** Nested links under a collapsible group (sidebar submenu). */
    children?: readonly NavItem[];
};
export type NavSection = { label: string; items: NavItem[] };

/** Sidebar navigation. Modules are added here as they are built so the menu never links to a missing page. */
export const navSections: NavSection[] = [
    {
        label: "Overview",
        items: [
            { title: "Dashboard", href: "/", icon: LayoutDashboardIcon },
            {
                title: "Approvals",
                href: "/approvals",
                icon: InboxIcon,
                permission: [
                    "leave:approve:delegated",
                    "leave:approve:team",
                    "leave:approve:department",
                    "leave:approve:all",
                    "timesheet:approve:delegated",
                    "timesheet:approve:team",
                    "timesheet:approve:department",
                    "timesheet:approve:all",
                    "employee:manage",
                    "attendance:correct",
                ],
            },
            {
                title: "Team",
                href: "/team",
                icon: UsersIcon,
                permission: [
                    "employee:view:team",
                    "employee:view:department",
                    "employee:view:all",
                    "attendance:view:team",
                    "attendance:view:department",
                    "attendance:view:all",
                ],
            },
            {
                title: "Reports",
                href: "/reports",
                icon: PieChartIcon,
                permission: [
                    "report:view:team",
                    "report:view:department",
                    "report:view:all",
                    "report:view:payroll",
                    "employee:view:all",
                    "employee:view:department",
                ],
            },
        ],
    },
    {
        label: "Self-service",
        items: [
            { title: "Digital ID", href: "/id-card", icon: IdCardIcon, permission: "employee:view:self" },
            {
                title: "Documents",
                href: "/documents",
                icon: FileTextIcon,
                permission: ["employee:view:self", "document:manage"],
            },
            { title: "Calendar", href: "/calendar", icon: CalendarDaysIcon },
            { title: "My payslips", href: "/payroll", icon: WalletIcon, permission: "payroll:view:self" },
            {
                title: "My performance",
                href: "/performance",
                icon: TargetIcon,
                permission: "performance:view:self",
            },
            { title: "My assets", href: "/assets", icon: LaptopIcon, permission: "asset:view:self" },
            {
                title: "AI policy library",
                href: "/ai/manage",
                icon: SlidersHorizontalIcon,
                permission: "ai:manage-documents",
            },
        ],
    },
    {
        label: "Attendance and timesheet",
        items: [
            {
                title: "Attendance",
                href: "/attendance",
                activeFor: ["/attendance/team", "/attendance/monthly", "/attendance/employee"],
                icon: CalendarCheckIcon,
                permission: [
                    "attendance:view:self",
                    "attendance:view:team",
                    "attendance:view:department",
                    "attendance:view:all",
                    "attendance:punch",
                ],
            },
            { title: "Timesheet", href: "/timesheet", icon: ClipboardListIcon, permission: "timesheet:submit" },
            {
                title: "Corrections / Regularization",
                href: "/attendance/manage",
                icon: ClipboardCheckIcon,
                permission: ["attendance:correct", "calendar:manage"],
            },
            {
                title: "Timesheet admin",
                href: "/timesheet/manage",
                icon: SlidersHorizontalIcon,
                permission: "timesheet:manage",
            },
        ],
    },
    {
        label: "Leave",
        items: [
            { title: "My leave", href: "/leave", icon: PlaneIcon, permission: "leave:apply" },
            {
                title: "Team leave",
                href: "/leave/team",
                icon: TreePalmIcon,
                permission: [
                    "leave:approve:delegated",
                    "leave:approve:team",
                    "leave:approve:department",
                    "leave:approve:all",
                    "leave:view:team",
                    "leave:view:department",
                    "leave:view:all",
                ],
            },
            {
                title: "Leave admin",
                href: "/leave/manage",
                icon: SlidersHorizontalIcon,
                permission: ["leave:manage-types", "leave:override"],
            },
        ],
    },
    {
        label: "People",
        items: [
            { title: "Employees", href: "/employees", icon: UsersRoundIcon, permission: "directory:view" },
            { title: "Org chart", href: "/org-chart", icon: NetworkIcon, permission: "directory:view" },
            { title: "My profile", href: "/profile", icon: UserRoundIcon, permission: "employee:view:self" },
            {
                title: "Profile requests",
                href: "/profile/requests",
                icon: UserRoundIcon,
                permission: "employee:view:self",
            },
            {
                title: "Review profile changes",
                href: "/profile/requests/manage",
                icon: ClipboardCheckIcon,
                permission: "employee:manage",
            },
        ],
    },
    {
        label: "Workplace",
        items: [
            { title: "Announcements", href: "/announcements", icon: MegaphoneIcon, permission: "announcement:view" },
            {
                title: "Manage announcements",
                href: "/announcements/manage",
                icon: SlidersHorizontalIcon,
                permission: "announcement:manage",
            },
            { title: "Helpdesk", href: "/helpdesk", icon: HeadsetIcon, permission: "helpdesk:create" },
            {
                title: "Helpdesk queue",
                href: "/helpdesk/manage",
                icon: InboxIcon,
                permission: "helpdesk:manage",
            },
            {
                title: "Asset inventory",
                href: "/assets/manage",
                icon: SlidersHorizontalIcon,
                permission: "asset:manage",
            },
            {
                title: "Team performance",
                href: "/performance/team",
                icon: UsersIcon,
                permission: [
                    "performance:manage",
                    "employee:manage",
                    "employee:view:team",
                    "employee:view:department",
                    "employee:view:all",
                ],
            },
            {
                title: "Performance cycles",
                href: "/performance/manage",
                icon: SlidersHorizontalIcon,
                permission: ["performance:manage", "employee:manage"],
            },
            { title: "My offboarding", href: "/offboarding", icon: LogOutIcon },
            {
                title: "Offboarding",
                href: "/offboarding/manage",
                icon: ClipboardCheckIcon,
                permission: ["employee:manage", "onboarding:manage"],
            },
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
            {
                title: "Payroll admin",
                href: "/payroll/manage",
                icon: SlidersHorizontalIcon,
                permission: "payroll:manage",
            },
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
    const filterItem = (item: NavItem): NavItem | null => {
        if (item.children?.length) {
            const children = item.children.map(filterItem).filter((child): child is NavItem => child !== null);
            if (children.length === 0) return null;
            return { ...item, children };
        }
        return isVisible(item) ? item : null;
    };
    return sections
        .map((section) => ({
            ...section,
            items: section.items.map(filterItem).filter((item): item is NavItem => item !== null),
        }))
        .filter((section) => section.items.length > 0);
}

export function isNavItemActive(pathname: string, href: string): boolean {
    return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function flattenNavItems(items: readonly NavItem[]): NavItem[] {
    return items.flatMap((item) => (item.children?.length ? [...item.children] : [item]));
}

/** The one menu item to highlight: the longest matching path, so a parent and its child never both light up. */
export function findActiveNavHref(pathname: string, items: readonly NavItem[]): string | null {
    let best: { href: string; length: number } | null = null;
    for (const item of flattenNavItems(items)) {
        for (const path of [item.href, ...(item.activeFor ?? [])]) {
            if (isNavItemActive(pathname, path) && (best === null || path.length > best.length)) {
                best = { href: item.href, length: path.length };
            }
        }
    }
    return best?.href ?? null;
}

export function navGroupContainsActive(pathname: string, item: NavItem, activeHref: string | null): boolean {
    if (!item.children?.length) return item.href === activeHref;
    return item.children.some(
        (child) =>
            child.href === activeHref ||
            (child.activeFor ?? []).some((path) => isNavItemActive(pathname, path) && child.href === activeHref),
    );
}
