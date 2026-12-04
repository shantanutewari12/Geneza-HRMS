"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { CreatePayrollPeriodInput, UpsertPayslipInput } from "@/features/payroll/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    closePayrollPeriodAction,
    createPayrollPeriodAction,
    createPayslipAction,
    getMyPayslipAction,
    getMyPayslipsAction,
    getPayrollPeriodsAction,
    getPayrollSnapshotAction,
    getPeriodPayslipsAction,
    publishPayslipAction,
    unpublishPayslipAction,
} from "@/server/actions/payroll-actions";

const keys = queryKeys.payroll;

/**
 * Payroll mutations never queue offline — downloads and creates must be live.
 */
const LIVE_ONLY = { networkMode: "always", retry: false } as const;

export function useGetPayrollPeriods(page = 1, status?: "OPEN" | "CLOSED") {
    return useQuery({
        queryKey: keys.withFilter({ view: "periods", page, status }),
        queryFn: async () => unwrapAction(await getPayrollPeriodsAction({ page, pageSize: 20, status })),
        placeholderData: keepPreviousData,
    });
}

export function useGetPeriodPayslips(periodId: string | undefined, page = 1, status?: "DRAFT" | "PUBLISHED") {
    return useQuery({
        queryKey: keys.withFilter({ view: "period-payslips", periodId, page, status }),
        queryFn: async () =>
            unwrapAction(
                await getPeriodPayslipsAction({
                    periodId: periodId as string,
                    page,
                    pageSize: 20,
                    status,
                }),
            ),
        enabled: Boolean(periodId),
        placeholderData: keepPreviousData,
    });
}

export function useGetMyPayslips(page = 1, year?: number) {
    return useQuery({
        queryKey: keys.withFilter({ view: "my", page, year }),
        queryFn: async () => unwrapAction(await getMyPayslipsAction({ page, pageSize: 12, year })),
        placeholderData: keepPreviousData,
    });
}

export function useGetMyPayslip(payslipId: string | null) {
    return useQuery({
        queryKey: keys.detail(payslipId ?? "none"),
        queryFn: async () => unwrapAction(await getMyPayslipAction({ payslipId: payslipId as string })),
        enabled: payslipId !== null,
    });
}

export function useGetPayrollSnapshot() {
    return useQuery({
        queryKey: keys.detail("snapshot"),
        queryFn: async () => unwrapAction(await getPayrollSnapshotAction({})),
    });
}

function useInvalidatePayroll() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useCreatePayrollPeriod() {
    const invalidate = useInvalidatePayroll();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: CreatePayrollPeriodInput) => unwrapAction(await createPayrollPeriodAction(input)),
        onSuccess: () => {
            toast.success("Payroll period created");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useClosePayrollPeriod() {
    const invalidate = useInvalidatePayroll();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (periodId: string) => unwrapAction(await closePayrollPeriodAction({ periodId })),
        onSuccess: () => {
            toast.success("Payroll period closed");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useCreatePayslip() {
    const invalidate = useInvalidatePayroll();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (input: UpsertPayslipInput) => unwrapAction(await createPayslipAction(input)),
        onSuccess: (data) => {
            toast.success(data.created ? "Payslip created" : "Payslip updated");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function usePublishPayslip() {
    const invalidate = useInvalidatePayroll();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (payslipId: string) => unwrapAction(await publishPayslipAction({ payslipId })),
        onSuccess: () => {
            toast.success("Payslip published");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useUnpublishPayslip() {
    const invalidate = useInvalidatePayroll();
    return useMutation({
        ...LIVE_ONLY,
        mutationFn: async (payslipId: string) => unwrapAction(await unpublishPayslipAction({ payslipId })),
        onSuccess: () => {
            toast.success("Payslip unpublished");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}
