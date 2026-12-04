"use server";

import {
    attendanceReportSchema,
    employeeDistributionSchema,
    exportAttendanceReportSchema,
    leaveReportSchema,
    payrollReportSchema,
    timesheetReportSchema,
} from "@/features/reports/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    exportAttendanceSummaryCsv,
    getAttendanceSummaryReport,
    getEmployeeDistributionReport,
    getLeaveSummaryReport,
    getPayrollRecordsReport,
    getTimesheetSummaryReport,
} from "@/server/services/reports";

const REPORT_VIEW = ["report:view:team", "report:view:department", "report:view:all"] as const;
const DISTRIBUTION = [
    "report:view:department",
    "report:view:all",
    "employee:view:all",
    "employee:view:department",
] as const;

export const getAttendanceSummaryReportAction = secureAction({
    permission: REPORT_VIEW,
    schema: attendanceReportSchema,
    handler: ({ actor, input }) => getAttendanceSummaryReport({ actor, input }),
});

export const exportAttendanceSummaryCsvAction = secureAction({
    permission: REPORT_VIEW,
    schema: exportAttendanceReportSchema,
    handler: ({ actor, input }) => exportAttendanceSummaryCsv({ actor, input }),
});

export const getLeaveSummaryReportAction = secureAction({
    permission: REPORT_VIEW,
    schema: leaveReportSchema,
    handler: ({ actor, input }) => getLeaveSummaryReport({ actor, input }),
});

export const getTimesheetSummaryReportAction = secureAction({
    permission: REPORT_VIEW,
    schema: timesheetReportSchema,
    handler: ({ actor, input }) => getTimesheetSummaryReport({ actor, input }),
});

export const getEmployeeDistributionReportAction = secureAction({
    permission: DISTRIBUTION,
    schema: employeeDistributionSchema,
    handler: ({ actor, input }) => getEmployeeDistributionReport({ actor, input }),
});

export const getPayrollRecordsReportAction = secureAction({
    permission: "report:view:payroll",
    schema: payrollReportSchema,
    handler: ({ actor, input }) => getPayrollRecordsReport({ actor, input }),
});
