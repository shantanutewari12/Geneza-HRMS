"use client";

import { ChevronsUpDownIcon, KeyRoundIcon, LogOutIcon } from "lucide-react";
import Link from "next/link";
import { UserAvatar } from "@/components/layout/user-avatar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { ROLE_LABELS, type UserRole } from "@/features/auth/constants";
import { logoutAction } from "@/server/actions/auth-actions";

export type NavUserData = { name: string; email: string; roles: UserRole[] };

export function NavUser({ user }: { user: NavUserData }) {
    const { isMobile } = useSidebar();
    const primaryRole = user.roles.find((role) => role !== "EMPLOYEE") ?? "EMPLOYEE";

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger
                        render={
                            <SidebarMenuButton size="lg" className="data-open:bg-sidebar-accent">
                                <UserAvatar name={user.name} />
                                <div className="grid flex-1 text-left leading-tight">
                                    <span className="truncate font-medium">{user.name}</span>
                                    <span className="truncate text-xs text-muted-foreground">
                                        {ROLE_LABELS[primaryRole]}
                                    </span>
                                </div>
                                <ChevronsUpDownIcon className="ml-auto size-4" />
                            </SidebarMenuButton>
                        }
                    />
                    <DropdownMenuContent side={isMobile ? "bottom" : "right"} align="end" className="min-w-56">
                        <div className="px-2 py-1.5">
                            <p className="truncate text-sm font-medium">{user.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                        </div>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                            <DropdownMenuItem render={<Link href="/account" />}>
                                <KeyRoundIcon /> Account &amp; password
                            </DropdownMenuItem>
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => void logoutAction()}>
                            <LogOutIcon /> Sign out
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
