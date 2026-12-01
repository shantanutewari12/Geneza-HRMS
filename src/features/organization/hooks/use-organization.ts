"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { unwrapAction, type ActionResult } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    createDepartmentAction,
    createDesignationAction,
    getDepartmentsAction,
    getDesignationsAction,
    updateDepartmentAction,
    updateDesignationAction,
} from "@/server/actions/organization-actions";

export function useGetDepartments() {
    return useQuery({
        queryKey: queryKeys.departments.all(),
        queryFn: async () => unwrapAction(await getDepartmentsAction({})),
        staleTime: 30_000,
    });
}

export function useGetDesignations(enabled = true) {
    return useQuery({
        queryKey: queryKeys.designations.all(),
        queryFn: async () => unwrapAction(await getDesignationsAction({})),
        enabled,
        staleTime: 30_000,
    });
}

function useOrganizationMutation<TInput, TResult>(
    run: (input: TInput) => Promise<ActionResult<TResult>>,
    message: string,
) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (input: TInput) => unwrapAction(await run(input)),
        onSuccess: () => {
            toast.success(message);
            void queryClient.invalidateQueries({ queryKey: queryKeys.departments.all() });
            void queryClient.invalidateQueries({ queryKey: queryKeys.designations.all() });
            void queryClient.invalidateQueries({ queryKey: queryKeys.employeeOptions.all() });
            void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
        },
        onError: (error) => toast.error(error.message),
    });
}

export const useCreateDepartment = () =>
    useOrganizationMutation(
        (input: Parameters<typeof createDepartmentAction>[0]) => createDepartmentAction(input),
        "Department created",
    );
export const useUpdateDepartment = () =>
    useOrganizationMutation(
        (input: Parameters<typeof updateDepartmentAction>[0]) => updateDepartmentAction(input),
        "Department updated",
    );
export const useCreateDesignation = () =>
    useOrganizationMutation(
        (input: Parameters<typeof createDesignationAction>[0]) => createDesignationAction(input),
        "Designation created",
    );
export const useUpdateDesignation = () =>
    useOrganizationMutation(
        (input: Parameters<typeof updateDesignationAction>[0]) => updateDesignationAction(input),
        "Designation updated",
    );
