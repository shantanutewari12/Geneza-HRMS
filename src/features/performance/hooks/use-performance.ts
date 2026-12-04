"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    CompleteReviewInput,
    CreateCycleInput,
    CreateGoalInput,
    GetMyPerformanceInput,
    ListCyclesInput,
    ListTeamPerformanceInput,
    SaveSelfReviewInput,
    SubmitReviewInput,
    UpdateCycleStatusInput,
    UpdateGoalInput,
} from "@/features/performance/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    completePerformanceReviewAction,
    createGoalAction,
    createPerformanceCycleAction,
    getMyPerformanceAction,
    listPerformanceCyclesAction,
    listTeamPerformanceAction,
    saveSelfReviewAction,
    submitSelfReviewAction,
    updateGoalAction,
    updatePerformanceCycleStatusAction,
} from "@/server/actions/performance-actions";

const keys = queryKeys.performance;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

function useInvalidate() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function usePerformanceCycles(filter: ListCyclesInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "cycles", ...filter }),
        queryFn: async () => unwrapAction(await listPerformanceCyclesAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useMyPerformance(filter: GetMyPerformanceInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "mine", ...filter }),
        queryFn: async () => unwrapAction(await getMyPerformanceAction(filter)),
    });
}

export function useTeamPerformance(filter: ListTeamPerformanceInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "team", ...filter }),
        queryFn: async () => unwrapAction(await listTeamPerformanceAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useCreatePerformanceCycle() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreateCycleInput) => unwrapAction(await createPerformanceCycleAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Cycle opened");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useUpdatePerformanceCycleStatus() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateCycleStatusInput) =>
            unwrapAction(await updatePerformanceCycleStatusAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Cycle updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useCreateGoal() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreateGoalInput) => unwrapAction(await createGoalAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Goal created");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useUpdateGoal() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateGoalInput) => unwrapAction(await updateGoalAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Goal updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useSaveSelfReview() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: SaveSelfReviewInput) => unwrapAction(await saveSelfReviewAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Self-review saved");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useSubmitSelfReview() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: SubmitReviewInput) => unwrapAction(await submitSelfReviewAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Review submitted");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useCompletePerformanceReview() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CompleteReviewInput) => unwrapAction(await completePerformanceReviewAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Review completed");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
