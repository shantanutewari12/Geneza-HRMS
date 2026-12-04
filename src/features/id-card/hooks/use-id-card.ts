"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { UpdateBloodGroupInput, UploadEmployeePhotoInput } from "@/features/id-card/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    getEmployeeIdCardAction,
    getMyIdCardAction,
    updateBloodGroupAction,
    uploadEmployeePhotoAction,
} from "@/server/actions/id-card-actions";

const keys = queryKeys.idCard;
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

export function useGetMyIdCard() {
    return useQuery({
        queryKey: keys.detail("self"),
        queryFn: async () => unwrapAction(await getMyIdCardAction({})),
    });
}

export function useGetEmployeeIdCard(employeeId: string | undefined) {
    return useQuery({
        queryKey: keys.detail(employeeId ?? "none"),
        queryFn: async () => unwrapAction(await getEmployeeIdCardAction({ employeeId: employeeId as string })),
        enabled: Boolean(employeeId),
    });
}

function useInvalidateIdCard() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all() });
    };
}

export function useUpdateBloodGroup() {
    const invalidate = useInvalidateIdCard();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpdateBloodGroupInput) => unwrapAction(await updateBloodGroupAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Blood group updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export function useUploadEmployeePhoto() {
    const invalidate = useInvalidateIdCard();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UploadEmployeePhotoInput) => unwrapAction(await uploadEmployeePhotoAction(input)),
        onSuccess: () => {
            invalidate();
            toast.success("Photo updated");
        },
        onError: (error: Error) => toast.error(error.message),
    });
}

export async function fileToBase64(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i += 1) binary += String.fromCharCode(bytes[i]!);
    return btoa(binary);
}
