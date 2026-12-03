import { z } from "zod";
import { isDateKey, parseMonthKey } from "@/features/attendance/utils/ist";
import { GENDERS } from "@/features/employees/constants";
import { LEAVE_DAY_PARTS, LEAVE_POLICY, LEAVE_STATUSES } from "@/features/leave/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

const dateKeySchema = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
    .refine(isDateKey, "Enter a valid date");

const monthKeySchema = z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Use the format YYYY-MM")
    .refine((value) => parseMonthKey(value) !== null, "Enter a valid month");

const yearSchema = z.number().int().min(LEAVE_POLICY.firstYear).max(2100);

/** Half-day steps only: 0.5, 1, 1.5 ... */
const daysSchema = z.number().multipleOf(0.5, "Use whole or half days");

const reasonSchema = z.string().trim().min(5, "Give a short reason (at least 5 characters)").max(500);

const periodFields = {
    leaveTypeId: z.uuid("Choose a leave type"),
    startDate: dateKeySchema,
    endDate: dateKeySchema,
    dayPart: z.enum(LEAVE_DAY_PARTS).default("FULL"),
};

const endNotBeforeStart = (value: { startDate: string; endDate: string }) => value.endDate >= value.startDate;
const endNotBeforeStartIssue = { message: "The end date cannot be before the start date", path: ["endDate"] };

export const applyLeaveSchema = z
    .object({ ...periodFields, reason: reasonSchema })
    .refine(endNotBeforeStart, endNotBeforeStartIssue);

/** Same period as an application, without the reason: the form asks "how many days would this be?" as it is filled. */
export const previewLeaveSchema = z.object(periodFields).refine(endNotBeforeStart, endNotBeforeStartIssue);

export const hrRecordLeaveSchema = z
    .object({ employeeId: z.uuid(), ...periodFields, reason: reasonSchema })
    .refine(endNotBeforeStart, endNotBeforeStartIssue);

const noteSchema = z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((value) => (value ? value : null));

export const decideLeaveSchema = z
    .object({ requestId: z.uuid(), decision: z.enum(["APPROVE", "REJECT"]), note: noteSchema })
    .refine((value) => value.decision === "APPROVE" || (value.note !== null && value.note.length >= 3), {
        message: "Say why the request is being rejected",
        path: ["note"],
    });

export const leaveRequestIdSchema = z.object({ requestId: z.uuid() });

export const listLeavesSchema = z.object({
    status: z.enum(LEAVE_STATUSES).optional(),
    search: z.string().trim().max(100).optional(),
    ...pagination,
});

export const leaveCalendarQuerySchema = z.object({ month: monthKeySchema });

export const balanceQuerySchema = z.object({ year: yearSchema, employeeId: z.uuid().optional() });

export const balanceOverviewSchema = z.object({
    year: yearSchema,
    search: z.string().trim().max(100).optional(),
    departmentId: z.uuid().optional(),
    ...pagination,
});

export const adjustBalanceSchema = z.object({
    employeeId: z.uuid(),
    leaveTypeId: z.uuid(),
    year: yearSchema,
    /** Positive adds days, negative takes them away. */
    days: daysSchema
        .min(-100, "That is too many days")
        .max(100, "That is too many days")
        .refine((value) => value !== 0, "Enter the days to add or remove"),
    reason: reasonSchema,
});

export const carryForwardSchema = z.object({ fromYear: yearSchema });

const leaveTypeFields = {
    name: z.string().trim().min(2, "Enter a name").max(60),
    description: z
        .string()
        .trim()
        .max(300)
        .nullish()
        .transform((value) => (value ? value : null)),
    /** Days granted each year. Null means no limit (for example unpaid leave). */
    annualDays: daysSchema.min(0).max(366).nullable(),
    carryForwardMax: daysSchema.min(0).max(366),
    isPaid: z.boolean(),
    allowHalfDay: z.boolean(),
    /** Count weekly offs and holidays inside the leave (for example maternity leave). */
    countNonWorkingDays: z.boolean(),
    minNoticeDays: z.number().int().min(0).max(90),
    maxPastDays: z.number().int().min(0).max(365),
    maxConsecutiveDays: z.number().int().min(1).max(LEAVE_POLICY.maxRequestDays).nullable(),
    applicableGender: z.enum(GENDERS).nullable(),
    isActive: z.boolean(),
};

export const createLeaveTypeSchema = z.object({
    code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z][A-Z0-9]{1,9}$/, "2 to 10 letters or digits, starting with a letter"),
    ...leaveTypeFields,
});

export const updateLeaveTypeSchema = z.object({ leaveTypeId: z.uuid(), ...leaveTypeFields });

export type ApplyLeaveInput = z.input<typeof applyLeaveSchema>;
export type ApplyLeaveData = z.output<typeof applyLeaveSchema>;
export type PreviewLeaveInput = z.input<typeof previewLeaveSchema>;
export type HrRecordLeaveInput = z.input<typeof hrRecordLeaveSchema>;
export type DecideLeaveInput = z.input<typeof decideLeaveSchema>;
export type ListLeavesInput = z.input<typeof listLeavesSchema>;
export type LeaveCalendarQueryInput = z.input<typeof leaveCalendarQuerySchema>;
export type BalanceQueryInput = z.input<typeof balanceQuerySchema>;
export type BalanceOverviewInput = z.input<typeof balanceOverviewSchema>;
export type AdjustBalanceInput = z.input<typeof adjustBalanceSchema>;
export type CarryForwardInput = z.input<typeof carryForwardSchema>;
export type CreateLeaveTypeInput = z.input<typeof createLeaveTypeSchema>;
export type CreateLeaveTypeData = z.output<typeof createLeaveTypeSchema>;
export type UpdateLeaveTypeInput = z.input<typeof updateLeaveTypeSchema>;
export type UpdateLeaveTypeData = z.output<typeof updateLeaveTypeSchema>;
