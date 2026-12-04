import { z } from "zod";
import { isDateKey } from "@/features/attendance/utils/ist";
import { parseTimeToMinutes } from "@/features/timesheets/utils/work-hours";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

const dateKeySchema = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
    .refine(isDateKey, "Enter a valid date");

const timeSchema = z
    .string()
    .trim()
    .transform((value) => (value.length >= 5 ? value.slice(0, 5) : value))
    .pipe(
        z
            .string()
            .regex(/^\d{2}:\d{2}$/, "Use 24-hour HH:mm")
            .refine((value) => parseTimeToMinutes(value) !== null, "Enter a valid time"),
    );

const optionalText = (max: number) =>
    z
        .string()
        .trim()
        .max(max)
        .nullish()
        .transform((value) => (value ? value : null));

export const createPeriodSchema = z
    .object({
        startDate: dateKeySchema,
        endDate: dateKeySchema,
    })
    .refine((value) => value.endDate >= value.startDate, {
        message: "End date must be on or after the start date",
        path: ["endDate"],
    });

export const periodIdSchema = z.object({ periodId: z.uuid() });

export const createGroupSchema = z.object({
    name: z.string().trim().min(2, "Enter a name").max(80),
    isActive: z.boolean().default(true),
});

export const updateGroupSchema = z.object({
    groupId: z.uuid(),
    name: z.string().trim().min(2, "Enter a name").max(80),
    isActive: z.boolean(),
});

export const listPeriodsSchema = z.object({
    // Inline tuple avoids a circular import with drizzle enums that also pull timesheet constants.
    status: z.enum(["OPEN", "CLOSED"]).optional(),
    ...pagination,
});

export const listGroupsSchema = z.object({
    activeOnly: z.boolean().optional(),
});

export const timesheetEntrySchema = z
    .object({
        periodId: z.uuid("Choose a period"),
        actualDate: dateKeySchema,
        groupId: z.uuid("Choose a project"),
        invoicable: z.boolean().default(false),
        itemVal: optionalText(120),
        fromTime: timeSchema,
        toTime: timeSchema,
        remarks: optionalText(500),
    })
    .superRefine((value, ctx) => {
        const from = parseTimeToMinutes(value.fromTime);
        const to = parseTimeToMinutes(value.toTime);
        if (from !== null && to !== null && to <= from) {
            ctx.addIssue({
                code: "custom",
                path: ["toTime"],
                message: "To time must be after from time",
            });
        }
        if (value.invoicable && !value.itemVal) {
            ctx.addIssue({
                code: "custom",
                path: ["itemVal"],
                message: "Item val is required when invoicable",
            });
        }
        if (!value.invoicable && value.itemVal) {
            ctx.addIssue({
                code: "custom",
                path: ["itemVal"],
                message: "Item val is only used when invoicable",
            });
        }
    });

export const updateTimesheetEntrySchema = timesheetEntrySchema.and(z.object({ entryId: z.uuid() }));

export const entryIdSchema = z.object({ entryId: z.uuid() });

export const submitTimesheetSchema = z.object({ periodId: z.uuid() });

const decisionNoteSchema = z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((value) => (value ? value : null));

export const decideTimesheetSchema = z
    .object({
        timesheetId: z.uuid(),
        decision: z.enum(["APPROVE", "REJECT"]),
        note: decisionNoteSchema,
    })
    .refine((value) => value.decision === "APPROVE" || (value.note !== null && value.note.length >= 3), {
        message: "Say why the timesheet is being rejected",
        path: ["note"],
    });

export const listTimesheetsForReviewSchema = z.object({
    status: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"]).optional(),
    periodId: z.uuid().optional(),
    search: z.string().trim().max(100).optional(),
    ...pagination,
});

export const timesheetIdSchema = z.object({ timesheetId: z.uuid() });

export const listMyEntriesSchema = z.object({
    periodId: z.uuid(),
    ...pagination,
});

export const periodQuerySchema = z.object({
    periodId: z.uuid().optional(),
});

export type CreatePeriodInput = z.input<typeof createPeriodSchema>;
export type CreatePeriodData = z.output<typeof createPeriodSchema>;
export type CreateGroupInput = z.input<typeof createGroupSchema>;
export type CreateGroupData = z.output<typeof createGroupSchema>;
export type UpdateGroupInput = z.input<typeof updateGroupSchema>;
export type UpdateGroupData = z.output<typeof updateGroupSchema>;
export type TimesheetEntryInput = z.input<typeof timesheetEntrySchema>;
export type TimesheetEntryData = z.output<typeof timesheetEntrySchema>;
export type UpdateTimesheetEntryInput = z.input<typeof updateTimesheetEntrySchema>;
export type UpdateTimesheetEntryData = z.output<typeof updateTimesheetEntrySchema>;
export type SubmitTimesheetInput = z.input<typeof submitTimesheetSchema>;
export type DecideTimesheetInput = z.input<typeof decideTimesheetSchema>;
export type ListTimesheetsForReviewInput = z.input<typeof listTimesheetsForReviewSchema>;
export type ListMyEntriesInput = z.input<typeof listMyEntriesSchema>;
export type ListPeriodsInput = z.input<typeof listPeriodsSchema>;
