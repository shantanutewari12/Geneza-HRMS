"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    AskAiInput,
    ListAiDocumentsInput,
    ListConversationsInput,
    UploadAiDocumentInput,
} from "@/features/ai-assistant/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    archiveAiDocumentAction,
    askAiAssistantAction,
    deleteAiDocumentAction,
    getAiConversationThreadAction,
    listAiConversationsAction,
    listAiDocumentsAction,
    reindexAiDocumentAction,
    uploadAiDocumentAction,
} from "@/server/actions/ai-actions";

const keys = queryKeys.aiAssistant;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

function useInvalidateAi() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useAiConversations(filter: ListConversationsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "conversations", ...filter }),
        queryFn: async () => unwrapAction(await listAiConversationsAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useAiConversationThread(conversationId: string | null) {
    return useQuery({
        queryKey: conversationId ? keys.detail(conversationId) : [...keys.all(), "thread", "none"],
        queryFn: async () => unwrapAction(await getAiConversationThreadAction({ conversationId: conversationId! })),
        enabled: Boolean(conversationId),
    });
}

export function useAskAi() {
    const invalidate = useInvalidateAi();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: AskAiInput) => unwrapAction(await askAiAssistantAction(input)),
        onSuccess: () => {
            invalidate();
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useAiDocuments(filter: ListAiDocumentsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "documents", ...filter }),
        queryFn: async () => unwrapAction(await listAiDocumentsAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useUploadAiDocument() {
    const invalidate = useInvalidateAi();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UploadAiDocumentInput) => unwrapAction(await uploadAiDocumentAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Policy document uploaded");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useReindexAiDocument() {
    const invalidate = useInvalidateAi();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (documentId: string) => unwrapAction(await reindexAiDocumentAction({ documentId })),
        onSuccess: () => {
            invalidate();
            toast.success("Document reindexed");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useArchiveAiDocument() {
    const invalidate = useInvalidateAi();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (documentId: string) => unwrapAction(await archiveAiDocumentAction({ documentId })),
        onSuccess: () => {
            invalidate();
            toast.success("Document archived");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useDeleteAiDocument() {
    const invalidate = useInvalidateAi();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (documentId: string) => unwrapAction(await deleteAiDocumentAction({ documentId })),
        onSuccess: () => {
            invalidate();
            toast.success("Document deleted");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
