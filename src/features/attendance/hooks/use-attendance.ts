"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    CreateHolidayInput,
    HrCorrectionInput,
    MonthlyReportQueryInput,
    MonthQueryInput,
    RequestCorrectionInput,
    ReviewCorrectionInput,
    RosterQueryInput,
} from "@/features/attendance/schemas";
import type { CorrectionStatus } from "@/features/attendance/constants";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    cancelCorrectionAction,
    createHolidayAction,
    deleteHolidayAction,
    exportMonthlyAttendanceAction,
    getCorrectionsForReviewAction,
    getFlaggedPunchesAction,
    getHolidaysAction,
    getMonthAction,
    getMonthlyReportAction,
    getMyCorrectionsAction,
    getRosterAction,
    getTodayAction,
    hrCorrectionAction,
    requestCorrectionAction,
    resolvePlaceAction,
    reviewCorrectionAction,
    reviewFlaggedPunchAction,
} from "@/server/actions/attendance-actions";

const keys = queryKeys.attendance;

export function useGetToday() {
    return useQuery({
        queryKey: keys.detail("today"),
        queryFn: async () => unwrapAction(await getTodayAction({})),
        refetchOnWindowFocus: true,
    });
}

/**
 * The city and state for a position. Coordinates are rounded to about a kilometre for both the cache key and the
 * request, so walking around the office does not trigger new lookups.
 */
export function useGetPlace(position: { latitude: number; longitude: number } | null) {
    const latitude = position ? Math.round(position.latitude * 100) / 100 : null;
    const longitude = position ? Math.round(position.longitude * 100) / 100 : null;
    return useQuery({
        queryKey: ["place", latitude, longitude],
        queryFn: async () =>
            unwrapAction(await resolvePlaceAction({ latitude: latitude ?? 0, longitude: longitude ?? 0 })),
        enabled: latitude !== null && longitude !== null,
        staleTime: Infinity,
        retry: false,
    });
}

export function useGetMonth(query: MonthQueryInput, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "month", ...query }),
        queryFn: async () => unwrapAction(await getMonthAction(query)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useGetRoster(query: RosterQueryInput, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "roster", ...query }),
        queryFn: async () => unwrapAction(await getRosterAction(query)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useGetMonthlyReport(query: MonthlyReportQueryInput, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "report", ...query }),
        queryFn: async () => unwrapAction(await getMonthlyReportAction(query)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useExportMonthlyAttendance() {
    return useMutation({
        mutationFn: async (input: Omit<MonthlyReportQueryInput, "page" | "pageSize">) =>
            unwrapAction(await exportMonthlyAttendanceAction(input)),
        onSuccess: (result) => {
            const blob = new Blob([result.body], { type: result.contentType });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = result.fileName;
            anchor.click();
            URL.revokeObjectURL(url);
            toast.success("CSV downloaded");
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useGetMyCorrections(page: number, status?: CorrectionStatus) {
    return useQuery({
        queryKey: keys.withFilter({ view: "my-corrections", page, status }),
        queryFn: async () => unwrapAction(await getMyCorrectionsAction({ page, pageSize: 5, status })),
        placeholderData: keepPreviousData,
    });
}

export function useGetCorrectionsForReview(filter: { status?: CorrectionStatus; page: number }) {
    return useQuery({
        queryKey: keys.withFilter({ view: "review", ...filter }),
        queryFn: async () => unwrapAction(await getCorrectionsForReviewAction({ ...filter, pageSize: 10 })),
        placeholderData: keepPreviousData,
    });
}

export function useGetFlaggedPunches(filter: { includeReviewed: boolean; page: number }) {
    return useQuery({
        queryKey: keys.withFilter({ view: "flagged", ...filter }),
        queryFn: async () => unwrapAction(await getFlaggedPunchesAction({ ...filter, pageSize: 10 })),
        placeholderData: keepPreviousData,
    });
}

export function useGetHolidays(year: number) {
    return useQuery({
        queryKey: keys.withFilter({ view: "holidays", year }),
        queryFn: async () => unwrapAction(await getHolidaysAction({ year })),
    });
}

function useInvalidateAttendance() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.all() });
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLogs.all() });
    };
}

export function useRequestCorrection() {
    const invalidate = useInvalidateAttendance();
    return useMutation({
        mutationFn: async (input: RequestCorrectionInput) => unwrapAction(await requestCorrectionAction(input)),
        onSuccess: () => {
            toast.success("Correction request sent to HR");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useCancelCorrection() {
    const invalidate = useInvalidateAttendance();
    return useMutation({
        mutationFn: async (correctionId: string) => unwrapAction(await cancelCorrectionAction({ correctionId })),
        onSuccess: () => {
            toast.success("Request cancelled");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useReviewCorrection() {
    const invalidate = useInvalidateAttendance();
    return useMutation({
        mutationFn: async (input: ReviewCorrectionInput) => unwrapAction(await reviewCorrectionAction(input)),
        onSuccess: (_data, variables) => {
            toast.success(variables.decision === "APPROVE" ? "Correction approved" : "Correction rejected");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useHrCorrection() {
    const invalidate = useInvalidateAttendance();
    return useMutation({
        mutationFn: async (input: HrCorrectionInput) => unwrapAction(await hrCorrectionAction(input)),
        onSuccess: () => {
            toast.success("Attendance corrected");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useReviewFlaggedPunch() {
    const invalidate = useInvalidateAttendance();
    return useMutation({
        mutationFn: async (punchId: string) => unwrapAction(await reviewFlaggedPunchAction({ punchId })),
        onSuccess: () => {
            toast.success("Marked as reviewed");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useCreateHoliday() {
    const invalidate = useInvalidateAttendance();
    return useMutation({
        mutationFn: async (input: CreateHolidayInput) => unwrapAction(await createHolidayAction(input)),
        onSuccess: () => {
            toast.success("Holiday added");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}

export function useDeleteHoliday() {
    const invalidate = useInvalidateAttendance();
    return useMutation({
        mutationFn: async (holidayId: string) => unwrapAction(await deleteHolidayAction({ holidayId })),
        onSuccess: () => {
            toast.success("Holiday removed");
            invalidate();
        },
        onError: (error) => toast.error(error.message),
    });
}
