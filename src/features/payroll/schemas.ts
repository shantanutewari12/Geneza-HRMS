import { z } from "zod";
import { DEFAULT_PAYSLIP_CURRENCY } from "@/features/payroll/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

const money = z
    .number({ error: "Enter an amount" })
    .finite("Enter a valid amount")
    .min(0, "Amount cannot be negative")
    .max(9_999_999_999.99, "Amount is too large")
    .transform((value) => Math.round(value * 100) / 100);

const optionalNotes = z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((value) => (value ? value : null));

export const createPayrollPeriodSchema = z.object({
    year: z.number().int().min(2000).max(2100),
    month: z.number().int().min(1).max(12),
});

export const payrollPeriodIdSchema = z.object({ periodId: z.uuid() });

export const listPayrollPeriodsSchema = z.object({
    status: z.enum(["OPEN", "CLOSED"]).optional(),
    ...pagination,
});

export const payslipAmountsSchema = z.object({
    currency: z.string().trim().min(3).max(3).default(DEFAULT_PAYSLIP_CURRENCY),
    gross: money,
    net: money,
    basic: money,
    hra: money,
    allowances: money,
    deductions: money,
    bonus: money.default(0),
    exGratia: money.default(0),
    notes: optionalNotes,
});

export const upsertPayslipSchema = payslipAmountsSchema.extend({
    employeeId: z.uuid("Choose an employee"),
    periodId: z.uuid("Choose a period"),
});

export const payslipIdSchema = z.object({ payslipId: z.uuid() });

export const listMyPayslipsSchema = z.object({
    year: z.number().int().min(2000).max(2100).optional(),
    ...pagination,
});

export const listPeriodPayslipsSchema = z.object({
    periodId: z.uuid(),
    status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
    ...pagination,
});

export type CreatePayrollPeriodInput = z.input<typeof createPayrollPeriodSchema>;
export type CreatePayrollPeriodData = z.output<typeof createPayrollPeriodSchema>;
export type UpsertPayslipInput = z.input<typeof upsertPayslipSchema>;
export type UpsertPayslipData = z.output<typeof upsertPayslipSchema>;
export type PayslipAmountsData = z.output<typeof payslipAmountsSchema>;
export type ListMyPayslipsInput = z.input<typeof listMyPayslipsSchema>;
export type ListPeriodPayslipsInput = z.input<typeof listPeriodPayslipsSchema>;
export type ListPayrollPeriodsInput = z.input<typeof listPayrollPeriodsSchema>;
