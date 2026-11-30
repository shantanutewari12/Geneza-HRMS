"use client";

import { SearchIcon, ShieldCheckIcon, UserCheckIcon, UserXIcon } from "lucide-react";
import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { RefreshBtn } from "@/components/layout/refresh-btn";
import { StatusBadge } from "@/components/layout/status-badge";
import { UserAvatar } from "@/components/layout/user-avatar";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ManageAccessSheet } from "@/features/auth/components/manage-access-sheet";
import { ROLE_LABELS, type UserRole } from "@/features/auth/constants";
import { useGetUsers, useSetUserActive } from "@/features/auth/hooks/use-users";
import { formatDateTime } from "@/lib/date";

type UserRow = {
    id: string;
    name: string;
    email: string;
    roles: UserRole[];
    isActive: boolean;
    lastLoginAt: Date | null;
};

const PAGE_SIZE = 10;

export function UsersTable({ canManageRoles, currentUserId }: { canManageRoles: boolean; currentUserId: string }) {
    const [page, setPage] = useState(1);
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [editing, setEditing] = useState<UserRow | null>(null);
    const [toggling, setToggling] = useState<UserRow | null>(null);

    const query = useGetUsers({ page, pageSize: PAGE_SIZE, search: search || undefined });
    const setActive = useSetUserActive();
    const data = query.data;

    function submitSearch(event: React.FormEvent) {
        event.preventDefault();
        setPage(1);
        setSearch(searchInput.trim());
    }

    function confirmToggle() {
        if (!toggling) return;
        setActive.mutate({ userId: toggling.id, isActive: !toggling.isActive }, { onSettled: () => setToggling(null) });
    }

    const actions = (user: UserRow) => (
        <div className="flex justify-end gap-1">
            {canManageRoles ? (
                <Button variant="outline" size="sm" onClick={() => setEditing(user)}>
                    <ShieldCheckIcon /> Roles
                </Button>
            ) : null}
            <Button
                variant="outline"
                size="sm"
                disabled={user.id === currentUserId}
                onClick={() => setToggling(user)}
                title={user.id === currentUserId ? "You cannot deactivate your own account" : undefined}
            >
                {user.isActive ? <UserXIcon /> : <UserCheckIcon />}
                {user.isActive ? "Deactivate" : "Reactivate"}
            </Button>
        </div>
    );

    const roleBadges = (roles: UserRole[]) => (
        <div className="flex flex-wrap gap-1">
            {roles
                .filter((role) => role !== "EMPLOYEE" || roles.length === 1)
                .map((role) => (
                    <Badge key={role} variant="outline">
                        {ROLE_LABELS[role]}
                    </Badge>
                ))}
        </div>
    );

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <form onSubmit={submitSearch} className="relative w-full sm:max-w-xs">
                        <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
                        <Input
                            value={searchInput}
                            onChange={(event) => setSearchInput(event.target.value)}
                            placeholder="Search name or email"
                            aria-label="Search users"
                            className="pl-8"
                        />
                    </form>
                    <RefreshBtn onRefresh={() => void query.refetch()} isRefreshing={query.isFetching} />
                </div>

                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.items.length === 0}
                    emptyTitle="No users found"
                    emptyDescription={search ? "Try a different search." : undefined}
                    onRetry={() => void query.refetch()}
                >
                    {/* Table on desktop */}
                    <div className="hidden md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>User</TableHead>
                                    <TableHead>Roles</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Last sign-in</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data?.items.map((user) => (
                                    <TableRow key={user.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <UserAvatar name={user.name} />
                                                <div className="min-w-0">
                                                    <p className="truncate font-medium">{user.name}</p>
                                                    <p className="truncate text-xs text-muted-foreground">
                                                        {user.email}
                                                    </p>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>{roleBadges(user.roles)}</TableCell>
                                        <TableCell>
                                            <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} />
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {formatDateTime(user.lastLoginAt)}
                                        </TableCell>
                                        <TableCell>{actions(user)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>

                    {/* Cards on mobile */}
                    <ul className="space-y-3 md:hidden">
                        {data?.items.map((user) => (
                            <li key={user.id} className="space-y-3 rounded-lg border p-3">
                                <div className="flex items-center gap-3">
                                    <UserAvatar name={user.name} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-medium">{user.name}</p>
                                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                                    </div>
                                    <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} />
                                </div>
                                {roleBadges(user.roles)}
                                <p className="text-xs text-muted-foreground">
                                    Last sign-in: {formatDateTime(user.lastLoginAt)}
                                </p>
                                {actions(user)}
                            </li>
                        ))}
                    </ul>

                    {data ? (
                        <CustomPagination
                            page={data.page}
                            totalPages={data.totalPages}
                            totalItems={data.total}
                            pageSize={data.pageSize}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>

            <ManageAccessSheet user={editing} onClose={() => setEditing(null)} />

            <AlertDialog open={toggling !== null} onOpenChange={(open) => !open && setToggling(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {toggling?.isActive ? "Deactivate this user?" : "Reactivate this user?"}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {toggling?.isActive
                                ? `${toggling.name} will be signed out everywhere and will not be able to sign in until reactivated.`
                                : `${toggling?.name} will be able to sign in again.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            variant={toggling?.isActive ? "destructive" : "default"}
                            onClick={confirmToggle}
                            disabled={setActive.isPending}
                        >
                            {toggling?.isActive ? "Deactivate" : "Reactivate"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}
