"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { CreateCompanyEventInput, UpdateCompanyEventInput } from "@/features/calendar/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    createCompanyEventAction,
    deleteCompanyEventAction,
    getCompanyCalendarAction,
    updateCompanyEventAction,
} from "@/server/actions/calendar-actions";

const keys = queryKeys.calendar;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

export function useGetCompanyCalendar(month: string) {
    return useQuery({
        queryKey: keys.withFilter({ month }),
        queryFn: async () => unwrapAction(await getCompanyCalendarAction({ month })),
    });
}

function useInvalidate() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useCreateCompanyEvent() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreateCompanyEventInput) => unwrapAction(await createCompanyEventAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Event created");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useUpdateCompanyEvent() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateCompanyEventInput) => unwrapAction(await updateCompanyEventAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Event updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useDeleteCompanyEvent() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (eventId: string) => unwrapAction(await deleteCompanyEventAction({ eventId })),
        onSuccess: () => {
            invalidate();
            toast.success("Event deleted");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
