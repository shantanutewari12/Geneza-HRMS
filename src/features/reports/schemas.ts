import { z } from "zod";
import { parseMonthKey } from "@/features/attendance/utils/ist";

const monthKeySchema = z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Use the format YYYY-MM")
    .refine((value) => parseMonthKey(value) !== null, "Enter a valid month");

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

export const attendanceReportSchema = z.object({
    month: monthKeySchema,
    departmentId: z.uuid().optional(),
    ...pagination,
});

export const leaveReportSchema = z.object({
    month: monthKeySchema.optional(),
    year: z.number().int().min(2000).max(2100).optional(),
    departmentId: z.uuid().optional(),
});

export const timesheetReportSchema = z.object({
    periodId: z.uuid().optional(),
    departmentId: z.uuid().optional(),
});

export const employeeDistributionSchema = z.object({
    departmentId: z.uuid().optional(),
});

export const payrollReportSchema = z.object({
    periodId: z.uuid().optional(),
});

export const exportAttendanceReportSchema = z.object({
    month: monthKeySchema,
    departmentId: z.uuid().optional(),
});

export type AttendanceReportInput = z.input<typeof attendanceReportSchema>;
export type LeaveReportInput = z.input<typeof leaveReportSchema>;
export type TimesheetReportInput = z.input<typeof timesheetReportSchema>;
export type EmployeeDistributionInput = z.input<typeof employeeDistributionSchema>;
export type PayrollReportInput = z.input<typeof payrollReportSchema>;
export type ExportAttendanceReportInput = z.input<typeof exportAttendanceReportSchema>;
