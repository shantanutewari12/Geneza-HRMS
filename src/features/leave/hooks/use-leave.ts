"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { LeaveStatus } from "@/features/leave/constants";
import type {
    AdjustBalanceInput,
    ApplyLeaveInput,
    BalanceOverviewInput,
    CreateLeaveTypeInput,
    DecideLeaveInput,
    HrRecordLeaveInput,
    PreviewLeaveInput,
    UpdateLeaveTypeInput,
} from "@/features/leave/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    adjustBalanceAction,
    applyLeaveAction,
    cancelLeaveAction,
    carryForwardAction,
    createLeaveTypeAction,
    decideLeaveAction,
    getBalanceOverviewAction,
    getLeaveCalendarAction,
    getLeaveSnapshotAction,
    getLeavesForReviewAction,
    getLeaveTypesAction,
    getMyBalancesAction,
    getMyLeavesAction,
    previewLeaveAction,
    recordLeaveAction,
    updateLeaveTypeAction,
} from "@/server/actions/leave-actions";

const keys = queryKeys.leaves;

/**
 * Leave changes are never queued for later. By default a mutation made offline is paused and sent when the
 * connection returns, which would apply or approve leave long after the person decided, against a balance that may
 * have changed. Failing straight away tells them to try again when they are online.
 */
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

export function useGetMyBalances(year?: number) {
    return useQuery({
        queryKey: keys.withFilter({ view: "balances", year }),
        queryFn: async () => unwrapAction(await getMyBalancesAction({ year })),
    });
}

export function useGetMyLeaves(page: number, status?: LeaveStatus) {
    return useQuery({
        queryKey: keys.withFilter({ view: "mine", page, status }),
        queryFn: async () => unwrapAction(await getMyLeavesAction({ page, pageSize: 6, status })),
        placeholderData: keepPreviousData,
    });
}

export function useGetLeaveCalendar(month: string) {
    return useQuery({
        queryKey: keys.withFilter({ view: "calendar", month }),
        queryFn: async () => unwrapAction(await getLeaveCalendarAction({ month })),
        placeholderData: keepPreviousData,
    });
}

export function useGetLeaveSnapshot() {
    return useQuery({
        queryKey: keys.detail("snapshot"),
        queryFn: async () => unwrapAction(await getLeaveSnapshotAction({})),
    });
}

export function useGetLeavesForReview(filter: { status?: LeaveStatus; search?: string; page: number }) {
    return useQuery({
        queryKey: keys.withFilter({ view: "review", ...filter }),
        queryFn: async () => unwrapAction(await getLeavesForReviewAction({ ...filter, pageSize: 10 })),
        placeholderData: keepPreviousData,
    });
}

export function useGetBalanceOverview(query: BalanceOverviewInput, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "overview", ...query }),
        queryFn: async () => unwrapAction(await getBalanceOverviewAction(query)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useGetLeaveTypes(enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "types" }),
        queryFn: async () => unwrapAction(await getLeaveTypesAction({})),
        enabled,
    });
}

/** "How many days would this be, and what would be left?" as the application form is filled in. */
export function usePreviewLeave(input: PreviewLeaveInput | null) {
    return useQuery({
        queryKey: keys.withFilter({ view: "preview", ...input }),
        queryFn: async () => unwrapAction(await previewLeaveAction(input as PreviewLeaveInput)),
        enabled: input !== null,
        placeholderData: keepPreviousData,
        staleTime: 0,
    });
}

/** Leave touches balances, the team calendar, attendance and the audit log, so any change refreshes all of them. */
function useInvalidateLeave() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.attendance.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useApplyLeave() {
    const invalidate = useInvalidateLeave();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: ApplyLeaveInput) => unwrapAction(await applyLeaveAction(input)),
        onSuccess: () => {
            toast.success("Leave request sent for approval");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useCancelLeave() {
    const invalidate = useInvalidateLeave();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (requestId: string) => unwrapAction(await cancelLeaveAction({ requestId })),
        onSuccess: () => {
            toast.success("Leave cancelled");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useDecideLeave() {
    const invalidate = useInvalidateLeave();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: DecideLeaveInput) => unwrapAction(await decideLeaveAction(input)),
        onSuccess: (_data, variables) => {
            toast.success(variables.decision === "APPROVE" ? "Leave approved" : "Leave rejected");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useCreateLeaveType() {
    const invalidate = useInvalidateLeave();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreateLeaveTypeInput) => unwrapAction(await createLeaveTypeAction(input)),
        onSuccess: () => {
            toast.success("Leave type created");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useUpdateLeaveType() {
    const invalidate = useInvalidateLeave();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateLeaveTypeInput) => unwrapAction(await updateLeaveTypeAction(input)),
        onSuccess: () => {
            toast.success("Leave type updated");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useRecordLeave() {
    const invalidate = useInvalidateLeave();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: HrRecordLeaveInput) => unwrapAction(await recordLeaveAction(input)),
        onSuccess: () => {
            toast.success("Leave recorded");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useAdjustBalance() {
    const invalidate = useInvalidateLeave();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: AdjustBalanceInput) => unwrapAction(await adjustBalanceAction(input)),
        onSuccess: () => {
            toast.success("Balance adjusted");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useCarryForward() {
    const invalidate = useInvalidateLeave();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (fromYear: number) => unwrapAction(await carryForwardAction({ fromYear })),
        onSuccess: (summary) => {
            toast.success(
                summary.days > 0
                    ? `Carried ${summary.days} days forward for ${summary.employees} employees`
                    : "Nothing to carry forward",
            );
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}
