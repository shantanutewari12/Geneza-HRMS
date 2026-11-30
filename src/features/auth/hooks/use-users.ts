"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ListUsersInput } from "@/features/auth/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import { getUsersAction, setUserActiveAction, updateUserRolesAction } from "@/server/actions/user-actions";

export function useGetUsers(filter: ListUsersInput) {
    return useQuery({
        queryKey: queryKeys.users.withFilter(filter),
        queryFn: async () => unwrapAction(await getUsersAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useUpdateUserRoles() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (input: Parameters<typeof updateUserRolesAction>[0]) =>
            unwrapAction(await updateUserRolesAction(input)),
        onSuccess: () => {
            toast.success("Roles updated");
            // Role changes also show up in the audit trail.
            void queryClient.invalidateQueries({ queryKey: queryKeys.users.all() });
            void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useSetUserActive() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (input: { userId: string; isActive: boolean }) =>
            unwrapAction(await setUserActiveAction(input)),
        onSuccess: (_data, variables) => {
            toast.success(variables.isActive ? "User reactivated" : "User deactivated");
            void queryClient.invalidateQueries({ queryKey: queryKeys.users.all() });
            void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
        },
        onError: (error) => toast.error(error.message),
    });
}
