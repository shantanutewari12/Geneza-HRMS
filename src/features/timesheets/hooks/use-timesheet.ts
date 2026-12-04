"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { TimesheetStatus } from "@/features/timesheets/constants";
import type {
    CreateGroupInput,
    CreatePeriodInput,
    DecideTimesheetInput,
    TimesheetEntryInput,
    UpdateGroupInput,
    UpdateTimesheetEntryInput,
} from "@/features/timesheets/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    closePeriodAction,
    createGroupAction,
    createPeriodAction,
    createTimesheetEntryAction,
    decideTimesheetAction,
    deleteTimesheetEntryAction,
    getGroupsAction,
    getMyEntriesAction,
    getMyTimesheetAction,
    getOpenPeriodsAction,
    getPeriodsAction,
    getTimesheetEntryAction,
    getTimesheetsForReviewAction,
    getTimesheetSnapshotAction,
    submitTimesheetAction,
    updateGroupAction,
    updateTimesheetEntryAction,
} from "@/server/actions/timesheet-actions";

const keys = queryKeys.timesheets;
const groupKeys = queryKeys.timesheetGroups;

const LIVE_ONLY = { networkMode: "always", retry: false } as const;

export function useGetOpenPeriods() {
    return useQuery({
        queryKey: keys.withFilter({ view: "open-periods" }),
        queryFn: async () => unwrapAction(await getOpenPeriodsAction({})),
    });
}

export function useGetMyTimesheet(periodId?: string) {
    return useQuery({
        queryKey: keys.detail(periodId ? `period:${periodId}` : "period:default"),
        queryFn: async () => unwrapAction(await getMyTimesheetAction({ periodId })),
        placeholderData: keepPreviousData,
    });
}

export function useGetMyEntries(periodId: string | undefined, page: number) {
    return useQuery({
        queryKey: keys.withFilter({ view: "entries", periodId, page }),
        queryFn: async () =>
            unwrapAction(await getMyEntriesAction({ periodId: periodId as string, page, pageSize: 5 })),
        enabled: Boolean(periodId),
        placeholderData: keepPreviousData,
    });
}

export function useGetTimesheetEntry(entryId: string | null) {
    return useQuery({
        queryKey: keys.detail(entryId ? `entry:${entryId}` : "entry:none"),
        queryFn: async () => unwrapAction(await getTimesheetEntryAction({ entryId: entryId as string })),
        enabled: entryId !== null,
    });
}

export function useGetTimesheetSnapshot() {
    return useQuery({
        queryKey: keys.detail("snapshot"),
        queryFn: async () => unwrapAction(await getTimesheetSnapshotAction({})),
    });
}

export function useGetPeriods(page = 1, status?: "OPEN" | "CLOSED") {
    return useQuery({
        queryKey: keys.withFilter({ view: "periods", page, status }),
        queryFn: async () => unwrapAction(await getPeriodsAction({ page, pageSize: 20, status })),
        placeholderData: keepPreviousData,
    });
}

export function useGetGroups(activeOnly = false, enabled = true) {
    return useQuery({
        queryKey: groupKeys.withFilter({ activeOnly }),
        queryFn: async () => unwrapAction(await getGroupsAction({ activeOnly })),
        enabled,
    });
}

function useInvalidateTimesheets() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: groupKeys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useCreateTimesheetEntry() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        mutationFn: async (input: TimesheetEntryInput) => unwrapAction(await createTimesheetEntryAction(input)),
        onSuccess: () => {
            toast.success("Entry saved");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useUpdateTimesheetEntry() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        mutationFn: async (input: UpdateTimesheetEntryInput) => unwrapAction(await updateTimesheetEntryAction(input)),
        onSuccess: () => {
            toast.success("Entry updated");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useDeleteTimesheetEntry() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (entryId: string) => unwrapAction(await deleteTimesheetEntryAction({ entryId })),
        onSuccess: () => {
            toast.success("Entry deleted");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useSubmitTimesheet() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (periodId: string) => unwrapAction(await submitTimesheetAction({ periodId })),
        onSuccess: () => {
            toast.success("Timesheet submitted");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useCreatePeriod() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreatePeriodInput) => unwrapAction(await createPeriodAction(input)),
        onSuccess: () => {
            toast.success("Period created");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useClosePeriod() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (periodId: string) => unwrapAction(await closePeriodAction({ periodId })),
        onSuccess: () => {
            toast.success("Period closed");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useCreateGroup() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreateGroupInput) => unwrapAction(await createGroupAction(input)),
        onSuccess: () => {
            toast.success("Project created");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useUpdateGroup() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateGroupInput) => unwrapAction(await updateGroupAction(input)),
        onSuccess: () => {
            toast.success("Project updated");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useGetTimesheetsForReview(filter: {
    status?: TimesheetStatus;
    periodId?: string;
    search?: string;
    page: number;
}) {
    return useQuery({
        queryKey: keys.withFilter({ view: "review", ...filter }),
        queryFn: async () => unwrapAction(await getTimesheetsForReviewAction({ ...filter, pageSize: 10 })),
        placeholderData: keepPreviousData,
    });
}

export function useDecideTimesheet() {
    const invalidate = useInvalidateTimesheets();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: DecideTimesheetInput) => unwrapAction(await decideTimesheetAction(input)),
        onSuccess: (_data, input) => {
            toast.success(input.decision === "APPROVE" ? "Timesheet approved" : "Timesheet rejected");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}
