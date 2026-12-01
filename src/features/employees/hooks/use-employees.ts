"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ListDirectoryInput } from "@/features/employees/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    createEmployeeAction,
    getDirectoryAction,
    getEmployeeOptionsAction,
    getEmployeeProfileAction,
    getOrgChartAction,
    setOnboardingTaskAction,
    updateEmployeeAction,
} from "@/server/actions/employee-actions";

export function useGetDirectory(filter: ListDirectoryInput) {
    return useQuery({
        queryKey: queryKeys.employees.withFilter(filter),
        queryFn: async () => unwrapAction(await getDirectoryAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useGetEmployeeProfile(employeeId: string) {
    return useQuery({
        queryKey: queryKeys.employees.detail(employeeId),
        queryFn: async () => unwrapAction(await getEmployeeProfileAction({ employeeId })),
    });
}

export function useGetOrgChart() {
    return useQuery({
        queryKey: queryKeys.orgChart.all(),
        queryFn: async () => unwrapAction(await getOrgChartAction({})),
    });
}

/** Reporting manager / team lead / buddy / department head pickers (HR and admins only). */
export function useGetEmployeeOptions(enabled = true) {
    return useQuery({
        queryKey: queryKeys.employeeOptions.all(),
        queryFn: async () => unwrapAction(await getEmployeeOptionsAction({})),
        enabled,
        staleTime: 60_000,
    });
}

function useInvalidateEmployees() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.employeeOptions.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.orgChart.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.departments.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useCreateEmployee() {
    const invalidate = useInvalidateEmployees();
    return useMutation({
        mutationFn: async (input: Parameters<typeof createEmployeeAction>[0]) =>
            unwrapAction(await createEmployeeAction(input)),
        onSuccess: () => {
            toast.success("Employee created");
            invalidate();
        },
        // Validation messages are shown inline by the form; everything else is a toast.
        onError: (error) => toast.error(error.message),
    });
}

export function useUpdateEmployee() {
    const invalidate = useInvalidateEmployees();
    return useMutation({
        mutationFn: async (input: Parameters<typeof updateEmployeeAction>[0]) =>
            unwrapAction(await updateEmployeeAction(input)),
        onSuccess: () => {
            toast.success("Employee updated");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useSetOnboardingTask() {
    const invalidate = useInvalidateEmployees();
    return useMutation({
        mutationFn: async (input: { taskId: string; completed: boolean }) =>
            unwrapAction(await setOnboardingTaskAction(input)),
        onSuccess: invalidate,
        onError: (error) => toast.error(error.message),
    });
}
