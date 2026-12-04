"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    AssignAssetInput,
    CreateAssetInput,
    ListAssetsInput,
    ListMyAssetsInput,
    ReturnAssetInput,
    UpdateAssetInput,
} from "@/features/assets/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    assignAssetAction,
    createAssetAction,
    listManagedAssetsAction,
    listMyAssetsAction,
    returnAssetAction,
    updateAssetAction,
} from "@/server/actions/asset-actions";

const keys = queryKeys.assets;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

function useInvalidate() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useMyAssets(filter: ListMyAssetsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "mine", ...filter }),
        queryFn: async () => unwrapAction(await listMyAssetsAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useManagedAssets(filter: ListAssetsInput = {}) {
    return useQuery({
        queryKey: keys.withFilter({ scope: "manage", ...filter }),
        queryFn: async () => unwrapAction(await listManagedAssetsAction(filter)),
        placeholderData: keepPreviousData,
    });
}

export function useCreateAsset() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreateAssetInput) => unwrapAction(await createAssetAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Asset created");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useUpdateAsset() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateAssetInput) => unwrapAction(await updateAssetAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Asset updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useAssignAsset() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: AssignAssetInput) => unwrapAction(await assignAssetAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Asset assigned");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useReturnAsset() {
    const invalidate = useInvalidate();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: ReturnAssetInput) => unwrapAction(await returnAssetAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Asset returned");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}
