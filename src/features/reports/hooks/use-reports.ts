"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
    AttendanceReportInput,
    EmployeeDistributionInput,
    ExportAttendanceReportInput,
    LeaveReportInput,
    PayrollReportInput,
    TimesheetReportInput,
} from "@/features/reports/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { queryKeys } from "@/lib/react-query/query-keys";
import {
    exportAttendanceSummaryCsvAction,
    getAttendanceSummaryReportAction,
    getEmployeeDistributionReportAction,
    getLeaveSummaryReportAction,
    getPayrollRecordsReportAction,
    getTimesheetSummaryReportAction,
} from "@/server/actions/report-actions";

const keys = queryKeys.reports;

export function useGetAttendanceSummaryReport(input: AttendanceReportInput, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "attendance", ...input }),
        queryFn: async () => unwrapAction(await getAttendanceSummaryReportAction(input)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useGetLeaveSummaryReport(input: LeaveReportInput, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "leave", ...input }),
        queryFn: async () => unwrapAction(await getLeaveSummaryReportAction(input)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useGetTimesheetSummaryReport(input: TimesheetReportInput, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "timesheet", ...input }),
        queryFn: async () => unwrapAction(await getTimesheetSummaryReportAction(input)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useGetEmployeeDistributionReport(input: EmployeeDistributionInput = {}, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "distribution", ...input }),
        queryFn: async () => unwrapAction(await getEmployeeDistributionReportAction(input)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useGetPayrollRecordsReport(input: PayrollReportInput = {}, enabled = true) {
    return useQuery({
        queryKey: keys.withFilter({ view: "payroll", ...input }),
        queryFn: async () => unwrapAction(await getPayrollRecordsReportAction(input)),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useExportAttendanceSummaryCsv() {
    return useMutation({
        mutationFn: async (input: ExportAttendanceReportInput) =>
            unwrapAction(await exportAttendanceSummaryCsvAction(input)),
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
