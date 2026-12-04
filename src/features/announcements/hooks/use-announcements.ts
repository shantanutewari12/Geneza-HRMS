"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    CreateAnnouncementInput,
    ListAnnouncementsInput,
    UpdateAnnouncementInput,
} from "@/features/announcements/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    createAnnouncementAction,
    getAnnouncementUnreadCountAction,
    listAnnouncementsAction,
    openAnnouncementAction,
    updateAnnouncementAction,
} from "@/server/actions/announcement-actions";

const keys = queryKeys.announcements;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

export function useListAnnouncements(filter: ListAnnouncementsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter(filter),
        queryFn: async () => unwrapAction(await listAnnouncementsAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useAnnouncementUnreadCount() {
    return useQuery({
        queryKey: keys.detail("unread"),
        queryFn: async () => unwrapAction(await getAnnouncementUnreadCountAction({})),
    });
}

function useInvalidate() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useOpenAnnouncement() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (announcementId: string) => unwrapAction(await openAnnouncementAction({ announcementId })),
        onSuccess: () => invalidate(),
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useCreateAnnouncement() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreateAnnouncementInput) => unwrapAction(await createAnnouncementAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Announcement published");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useUpdateAnnouncement() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateAnnouncementInput) => unwrapAction(await updateAnnouncementAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Announcement updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
