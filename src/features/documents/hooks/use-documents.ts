"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ListDocumentsInput, UploadDocumentInput } from "@/features/documents/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import { deleteDocumentAction, listDocumentsAction, uploadDocumentAction } from "@/server/actions/document-actions";

const keys = queryKeys.documents;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

export function useListDocuments(filter: ListDocumentsInput & { enabled?: boolean }) {
    const { enabled = true, ...queryFilter } = filter;
    return useQuery({
        queryKey: keys.withFilter(queryFilter),
        queryFn: async () => unwrapAction(await listDocumentsAction(queryFilter)),
        placeholderData: keepPreviousData,
        enabled,
    });
}

function useInvalidateDocuments() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useUploadDocument() {
    const invalidate = useInvalidateDocuments();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UploadDocumentInput) => unwrapAction(await uploadDocumentAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Document uploaded");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useDeleteDocument() {
    const invalidate = useInvalidateDocuments();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (documentId: string) => unwrapAction(await deleteDocumentAction({ documentId })),
        onSuccess: () => {
            invalidate();
            toast.success("Document deleted");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
