"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    CompleteOffboardingInput,
    InitiateOffboardingInput,
    ListOffboardingCasesInput,
    ToggleOffboardingTaskInput,
} from "@/features/offboarding/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    cancelOffboardingAction,
    completeOffboardingAction,
    getMyOffboardingAction,
    getOffboardingCaseAction,
    initiateOffboardingAction,
    listOffboardingCasesAction,
    toggleOffboardingTaskAction,
} from "@/server/actions/offboarding-actions";

const keys = queryKeys.offboarding;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

function useInvalidate() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useOffboardingCases(filter: ListOffboardingCasesInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "manage", ...filter }),
        queryFn: async () => unwrapAction(await listOffboardingCasesAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useOffboardingCase(caseId: string) {
    return useQuery({
        queryKey: keys.detail(caseId),
        queryFn: async () => unwrapAction(await getOffboardingCaseAction({ caseId })),
        enabled: Boolean(caseId),
    });
}

export function useMyOffboarding() {
    return useQuery({
        queryKey: keys.detail("mine"),
        queryFn: async () => unwrapAction(await getMyOffboardingAction({})),
    });
}

export function useInitiateOffboarding() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: InitiateOffboardingInput) => unwrapAction(await initiateOffboardingAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Offboarding started");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useToggleOffboardingTask() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: ToggleOffboardingTaskInput) => unwrapAction(await toggleOffboardingTaskAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Checklist updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useCompleteOffboarding() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CompleteOffboardingInput) => unwrapAction(await completeOffboardingAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Offboarding completed");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useCancelOffboarding() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (caseId: string) => unwrapAction(await cancelOffboardingAction({ caseId })),
        onSuccess: () => {
            invalidate();
            toast.success("Offboarding cancelled");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
