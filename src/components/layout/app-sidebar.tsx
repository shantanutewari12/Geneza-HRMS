"use client";

import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { BrandLogo } from "@/components/layout/brand-logo";
import {
    filterNavSections,
    findActiveNavHref,
    navGroupContainsActive,
    type NavItem,
    navSections,
} from "@/components/layout/nav-config";
import { NavUser, type NavUserData } from "@/components/layout/nav-user";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    SidebarRail,
    useSidebar,
} from "@/components/ui/sidebar";
import { clientEnv } from "@/data/env/client";
import type { PermissionType } from "@/server/access-control/permissions";

type AppSidebarProps = React.ComponentProps<typeof Sidebar> & {
    /** The signed-in user's permissions; only used to hide links they cannot use. The server still enforces access. */
    permissions: PermissionType[];
    user: NavUserData;
};

function NavLinkItem({
    item,
    activeHref,
    isMobile,
    setOpenMobile,
}: {
    item: NavItem;
    activeHref: string | null;
    isMobile: boolean;
    setOpenMobile: (open: boolean) => void;
}) {
    return (
        <SidebarMenuItem>
            <SidebarMenuButton
                tooltip={item.title}
                isActive={item.href === activeHref}
                render={<Link href={item.href} onClick={() => isMobile && setOpenMobile(false)} />}
            >
                <item.icon />
                <span>{item.title}</span>
            </SidebarMenuButton>
        </SidebarMenuItem>
    );
}

function NavGroupItem({
    item,
    pathname,
    activeHref,
    isMobile,
    setOpenMobile,
}: {
    item: NavItem;
    pathname: string;
    activeHref: string | null;
    isMobile: boolean;
    setOpenMobile: (open: boolean) => void;
}) {
    const children = item.children ?? [];
    const openByDefault = navGroupContainsActive(pathname, item, activeHref);

    return (
        <Collapsible defaultOpen={openByDefault} className="group/collapsible">
            <SidebarMenuItem>
                <CollapsibleTrigger nativeButton={false} render={<SidebarMenuButton tooltip={item.title} />}>
                    <item.icon />
                    <span>{item.title}</span>
                    <ChevronRightIcon className="ml-auto size-4 transition-transform group-data-open/collapsible:rotate-90" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <SidebarMenuSub>
                        {children.map((child) => (
                            <SidebarMenuSubItem key={child.href}>
                                <SidebarMenuSubButton
                                    isActive={child.href === activeHref}
                                    render={<Link href={child.href} onClick={() => isMobile && setOpenMobile(false)} />}
                                >
                                    <span>{child.title}</span>
                                </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                </CollapsibleContent>
            </SidebarMenuItem>
        </Collapsible>
    );
}

export function AppSidebar({ permissions, user, ...props }: AppSidebarProps) {
    const pathname = usePathname();
    const { isMobile, setOpenMobile } = useSidebar();
    const sections = useMemo(() => filterNavSections(navSections, permissions), [permissions]);
    const activeHref = findActiveNavHref(
        pathname,
        sections.flatMap((section) => section.items),
    );

    return (
        <Sidebar variant="floating" collapsible="icon" {...props}>
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" render={<Link href="/" />}>
                            <div className="flex size-8 shrink-0 items-center justify-center">
                                <BrandLogo variant="icon" className="size-8 object-contain" />
                            </div>
                            <div className="grid flex-1 text-left leading-tight">
                                <span className="truncate font-medium">{clientEnv.NEXT_PUBLIC_APP_NAME}</span>
                                <span className="truncate text-xs text-muted-foreground">Geneza Solutions</span>
                            </div>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>
            <SidebarContent>
                {sections.map((section) => (
                    <SidebarGroup key={section.label}>
                        <SidebarGroupLabel>{section.label}</SidebarGroupLabel>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                {section.items.map((item) =>
                                    item.children?.length ? (
                                        <NavGroupItem
                                            key={item.title}
                                            item={item}
                                            pathname={pathname}
                                            activeHref={activeHref}
                                            isMobile={isMobile}
                                            setOpenMobile={setOpenMobile}
                                        />
                                    ) : (
                                        <NavLinkItem
                                            key={item.href}
                                            item={item}
                                            activeHref={activeHref}
                                            isMobile={isMobile}
                                            setOpenMobile={setOpenMobile}
                                        />
                                    ),
                                )}
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                ))}
            </SidebarContent>
            <SidebarFooter>
                <NavUser user={user} />
            </SidebarFooter>
            <SidebarRail />
        </Sidebar>
    );
}
