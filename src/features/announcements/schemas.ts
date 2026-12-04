import { z } from "zod";
import { ANNOUNCEMENT_SCOPES } from "@/features/announcements/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

export const listAnnouncementsSchema = z.object({
    includeInactive: z.boolean().optional(),
    ...pagination,
});

export const announcementIdSchema = z.object({ announcementId: z.uuid() });

export const createAnnouncementSchema = z
    .object({
        title: z.string().trim().min(1, "Enter a title").max(160),
        body: z.string().trim().min(1, "Enter the announcement").max(10_000),
        scope: z.enum(ANNOUNCEMENT_SCOPES),
        departmentId: z.uuid().nullish(),
    })
    .superRefine((value, ctx) => {
        if (value.scope === "DEPARTMENT" && !value.departmentId) {
            ctx.addIssue({ code: "custom", message: "Choose a department.", path: ["departmentId"] });
        }
        if (value.scope === "COMPANY" && value.departmentId) {
            ctx.addIssue({
                code: "custom",
                message: "Company announcements cannot target a department.",
                path: ["departmentId"],
            });
        }
    })
    .transform((value) => ({
        ...value,
        departmentId: value.scope === "DEPARTMENT" ? (value.departmentId ?? null) : null,
    }));

export const updateAnnouncementSchema = z
    .object({
        announcementId: z.uuid(),
        title: z.string().trim().min(1).max(160).optional(),
        body: z.string().trim().min(1).max(10_000).optional(),
        isActive: z.boolean().optional(),
    })
    .superRefine((value, ctx) => {
        if (value.title === undefined && value.body === undefined && value.isActive === undefined) {
            ctx.addIssue({ code: "custom", message: "Nothing to update.", path: [] });
        }
    });

export type ListAnnouncementsInput = z.input<typeof listAnnouncementsSchema>;
export type CreateAnnouncementInput = z.input<typeof createAnnouncementSchema>;
export type CreateAnnouncementData = z.output<typeof createAnnouncementSchema>;
export type UpdateAnnouncementInput = z.input<typeof updateAnnouncementSchema>;
