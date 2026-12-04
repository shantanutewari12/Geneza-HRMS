"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    DecideProfileRequestInput,
    ListProfileRequestsInput,
    SubmitProfileChangeInput,
} from "@/features/profile-requests/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    approveProfileChangeAction,
    cancelProfileChangeAction,
    listMyProfileRequestsAction,
    listProfileRequestsManageAction,
    rejectProfileChangeAction,
    submitProfileChangeAction,
} from "@/server/actions/profile-request-actions";

const keys = queryKeys.profileRequests;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

export function useListMyProfileRequests(filter: ListProfileRequestsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ view: "mine", ...filter }),
        queryFn: async () => unwrapAction(await listMyProfileRequestsAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useListProfileRequestsManage(filter: ListProfileRequestsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ view: "manage", ...filter }),
        queryFn: async () => unwrapAction(await listProfileRequestsManageAction(filter)),
        placeholderData: keepPreviousData,
    });
}

function useInvalidate() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useSubmitProfileChange() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: SubmitProfileChangeInput) => unwrapAction(await submitProfileChangeAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Change request submitted");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useCancelProfileChange() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (requestId: string) => unwrapAction(await cancelProfileChangeAction({ requestId })),
        onSuccess: () => {
            invalidate();
            toast.success("Request cancelled");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useApproveProfileChange() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: DecideProfileRequestInput) => unwrapAction(await approveProfileChangeAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Request approved");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useRejectProfileChange() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: DecideProfileRequestInput) => unwrapAction(await rejectProfileChangeAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Request rejected");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
