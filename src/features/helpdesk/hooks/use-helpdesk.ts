"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    AddCommentInput,
    AssignTicketInput,
    CreateTicketInput,
    ListManageTicketsInput,
    ListMyTicketsInput,
    UpdateTicketStatusInput,
} from "@/features/helpdesk/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    addHelpdeskCommentAction,
    assignHelpdeskTicketAction,
    cancelHelpdeskTicketAction,
    createHelpdeskTicketAction,
    getHelpdeskTicketAction,
    listManageHelpdeskTicketsAction,
    listMyHelpdeskTicketsAction,
    updateHelpdeskTicketStatusAction,
} from "@/server/actions/helpdesk-actions";

const keys = queryKeys.helpdesk;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

function useInvalidate() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useMyHelpdeskTickets(filter: ListMyTicketsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "mine", ...filter }),
        queryFn: async () => unwrapAction(await listMyHelpdeskTicketsAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useManageHelpdeskTickets(filter: ListManageTicketsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "manage", ...filter }),
        queryFn: async () => unwrapAction(await listManageHelpdeskTicketsAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useHelpdeskTicket(ticketId: string) {
    return useQuery({
        queryKey: keys.detail(ticketId),
        queryFn: async () => unwrapAction(await getHelpdeskTicketAction({ ticketId })),
        enabled: Boolean(ticketId),
    });
}

export function useCreateHelpdeskTicket() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreateTicketInput) => unwrapAction(await createHelpdeskTicketAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Ticket created");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useAddHelpdeskComment() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: AddCommentInput) => unwrapAction(await addHelpdeskCommentAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Comment added");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useAssignHelpdeskTicket() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: AssignTicketInput) => unwrapAction(await assignHelpdeskTicketAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Ticket assigned");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useUpdateHelpdeskTicketStatus() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateTicketStatusInput) =>
            unwrapAction(await updateHelpdeskTicketStatusAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Ticket updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useCancelHelpdeskTicket() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (ticketId: string) => unwrapAction(await cancelHelpdeskTicketAction({ ticketId })),
        onSuccess: () => {
            invalidate();
            toast.success("Ticket cancelled");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
