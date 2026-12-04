import { z } from "zod";
import { COMPANY_EVENT_SCOPES } from "@/features/calendar/constants";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const calendarMonthSchema = z.object({
    month: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM"),
});

export const companyEventIdSchema = z.object({ eventId: z.uuid() });

export const createCompanyEventSchema = z
    .object({
        title: z.string().trim().min(1, "Enter a title").max(160),
        description: z
            .string()
            .trim()
            .max(2000)
            .nullish()
            .transform((value) => (value ? value : null)),
        startDate: dateKey,
        endDate: dateKey,
        scope: z.enum(COMPANY_EVENT_SCOPES),
        departmentId: z.uuid().nullish(),
    })
    .superRefine((value, ctx) => {
        if (value.endDate < value.startDate) {
            ctx.addIssue({
                code: "custom",
                message: "End date must be on or after the start date.",
                path: ["endDate"],
            });
        }
        if (value.scope === "DEPARTMENT" && !value.departmentId) {
            ctx.addIssue({ code: "custom", message: "Choose a department.", path: ["departmentId"] });
        }
        if (value.scope === "COMPANY" && value.departmentId) {
            ctx.addIssue({
                code: "custom",
                message: "Company events cannot target a department.",
                path: ["departmentId"],
            });
        }
    })
    .transform((value) => ({
        ...value,
        departmentId: value.scope === "DEPARTMENT" ? (value.departmentId ?? null) : null,
    }));

export const updateCompanyEventSchema = z
    .object({
        eventId: z.uuid(),
        title: z.string().trim().min(1).max(160).optional(),
        description: z
            .string()
            .trim()
            .max(2000)
            .nullish()
            .transform((value) => (value === undefined ? undefined : value ? value : null)),
        startDate: dateKey.optional(),
        endDate: dateKey.optional(),
        scope: z.enum(COMPANY_EVENT_SCOPES).optional(),
        departmentId: z.uuid().nullish(),
    })
    .superRefine((value, ctx) => {
        const start = value.startDate;
        const end = value.endDate;
        if (start && end && end < start) {
            ctx.addIssue({
                code: "custom",
                message: "End date must be on or after the start date.",
                path: ["endDate"],
            });
        }
        if (value.scope === "DEPARTMENT" && value.departmentId === null) {
            ctx.addIssue({ code: "custom", message: "Choose a department.", path: ["departmentId"] });
        }
    });

export type CalendarMonthInput = z.input<typeof calendarMonthSchema>;
export type CreateCompanyEventInput = z.input<typeof createCompanyEventSchema>;
export type CreateCompanyEventData = z.output<typeof createCompanyEventSchema>;
export type UpdateCompanyEventInput = z.input<typeof updateCompanyEventSchema>;
