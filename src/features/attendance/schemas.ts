import { z } from "zod";
import { CORRECTION_STATUSES, PUNCH_KINDS } from "@/features/attendance/constants";
import { isDateKey, parseMonthKey } from "@/features/attendance/utils/ist";
import { MATRIX_CODES } from "@/features/attendance/utils/matrix-status";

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

/** "HH:mm", 24-hour, India Standard Time. */
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use the 24-hour format HH:mm");

/** Where the device was at the tap. Without a fix the punch is still recorded, then flagged for HR review. */
export const punchLocationSchema = z.discriminatedUnion("status", [
    z.object({
        status: z.literal("SHARED"),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        /** Accuracy radius in metres, as reported by the device. */
        accuracy: z.number().min(0).max(1_000_000).nullish(),
    }),
    z.object({ status: z.literal("DENIED") }),
    z.object({ status: z.literal("UNAVAILABLE") }),
]);

/** A punch from the browser. The source can only be live or offline sync; corrections are created on the server. */
export const punchSchema = z.object({
    kind: z.enum(PUNCH_KINDS),
    /** One per tap, generated on the device. Re-sending the same key never records a second punch. */
    idempotencyKey: z.uuid(),
    deviceTime: z.iso
        .datetime({ offset: true })
        .nullish()
        .transform((value) => (value ? new Date(value) : null)),
    source: z.enum(["WEB", "OFFLINE_SYNC"]).default("WEB"),
    location: punchLocationSchema.default({ status: "UNAVAILABLE" }),
});

/** A position to be named (city and state). Never stored. */
export const placeQuerySchema = z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
});

export const monthQuerySchema = z.object({
    month: monthKeySchema,
    /** Defaults to the caller. Anyone else must be inside the caller's attendance scope. */
    employeeId: z.uuid().optional(),
});

export const rosterQuerySchema = z.object({
    date: dateKeySchema,
    search: z.string().trim().max(100).optional(),
    departmentId: z.uuid().optional(),
    ...pagination,
});

export const monthlyReportQuerySchema = z.object({
    month: monthKeySchema,
    search: z.string().trim().max(100).optional(),
    departmentId: z.uuid().optional(),
    designationId: z.uuid().optional(),
    /** Active = not EXITED; Exited = EXITED (from offboarding). */
    employeeStatus: z.enum(["ACTIVE", "EXITED"]).optional(),
    /** Matrix badge code; filters employees who have at least one matching day in the month. */
    attendanceStatus: z.enum(MATRIX_CODES).optional(),
    page: z.number().int().positive().optional(),
    pageSize: z.union([z.literal(10), z.literal(25), z.literal(50)]).optional(),
});

const correctionFields = {
    workDate: dateKeySchema,
    clockInTime: timeSchema,
    clockOutTime: timeSchema,
    reason: z.string().trim().min(5, "Explain what went wrong (at least 5 characters)").max(500),
};

const timesInOrder = (value: { clockInTime: string; clockOutTime: string }) => value.clockOutTime > value.clockInTime;
const timesInOrderIssue = { message: "Clock out must be after clock in", path: ["clockOutTime"] };

export const requestCorrectionSchema = z.object(correctionFields).refine(timesInOrder, timesInOrderIssue);

export const hrCorrectionSchema = z
    .object({ employeeId: z.uuid(), ...correctionFields })
    .refine(timesInOrder, timesInOrderIssue);

export const reviewCorrectionSchema = z
    .object({
        correctionId: z.uuid(),
        decision: z.enum(["APPROVE", "REJECT"]),
        note: z
            .string()
            .trim()
            .max(500)
            .nullish()
            .transform((value) => (value ? value : null)),
    })
    .refine((value) => value.decision === "APPROVE" || (value.note !== null && value.note.length >= 3), {
        message: "Say why the request is being rejected",
        path: ["note"],
    });

export const correctionIdSchema = z.object({ correctionId: z.uuid() });

export const listCorrectionsSchema = z.object({
    status: z.enum(CORRECTION_STATUSES).optional(),
    ...pagination,
});

export const listFlaggedPunchesSchema = z.object({
    includeReviewed: z.boolean().optional(),
    ...pagination,
});

export const punchIdSchema = z.object({ punchId: z.uuid() });

export const yearSchema = z.object({ year: z.number().int().min(2000).max(2100) });

export const createHolidaySchema = z.object({
    date: dateKeySchema,
    name: z.string().trim().min(2, "Enter the holiday name").max(100),
});

export const holidayIdSchema = z.object({ holidayId: z.uuid() });

export type PunchLocation = z.infer<typeof punchLocationSchema>;
export type PunchInput = z.input<typeof punchSchema>;
export type MonthQueryInput = z.input<typeof monthQuerySchema>;
export type RosterQueryInput = z.input<typeof rosterQuerySchema>;
export type MonthlyReportQueryInput = z.input<typeof monthlyReportQuerySchema>;
export type RequestCorrectionInput = z.input<typeof requestCorrectionSchema>;
export type RequestCorrectionData = z.output<typeof requestCorrectionSchema>;
export type HrCorrectionInput = z.input<typeof hrCorrectionSchema>;
export type ReviewCorrectionInput = z.input<typeof reviewCorrectionSchema>;
export type CreateHolidayInput = z.input<typeof createHolidaySchema>;
