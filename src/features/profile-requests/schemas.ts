import { z } from "zod";
import { PROFILE_CHANGE_STATUSES, PROFILE_CHANGEABLE_FIELDS } from "@/features/profile-requests/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

const optionalText = (max: number) =>
    z
        .string()
        .trim()
        .max(max)
        .nullish()
        .transform((value) => (value === undefined ? undefined : value ? value : null));

export const requestedChangesSchema = z
    .object({
        phone: optionalText(32),
        personalEmail: z
            .string()
            .trim()
            .email("Enter a valid email")
            .max(254)
            .nullish()
            .transform((value) => (value === undefined ? undefined : value ? value.toLowerCase() : null)),
        addressLine: optionalText(200),
        city: optionalText(80),
        state: optionalText(80),
        postalCode: optionalText(20),
        emergencyContactName: optionalText(120),
        emergencyContactPhone: optionalText(32),
        emergencyContactRelation: optionalText(80),
    })
    .superRefine((value, ctx) => {
        const keys = PROFILE_CHANGEABLE_FIELDS.filter((field) => value[field] !== undefined);
        if (keys.length === 0) {
            ctx.addIssue({ code: "custom", message: "Choose at least one field to change.", path: [] });
        }
    });

export const submitProfileChangeSchema = z.object({
    requestedChanges: requestedChangesSchema,
    note: z
        .string()
        .trim()
        .max(1000)
        .nullish()
        .transform((value) => (value ? value : null)),
});

export const listProfileRequestsSchema = z.object({
    status: z.enum(PROFILE_CHANGE_STATUSES).optional(),
    ...pagination,
});

export const profileRequestIdSchema = z.object({ requestId: z.uuid() });

export const decideProfileRequestSchema = z.object({
    requestId: z.uuid(),
    decisionNote: z
        .string()
        .trim()
        .max(1000)
        .nullish()
        .transform((value) => (value ? value : null)),
});

export type SubmitProfileChangeInput = z.input<typeof submitProfileChangeSchema>;
export type ListProfileRequestsInput = z.input<typeof listProfileRequestsSchema>;
export type DecideProfileRequestInput = z.input<typeof decideProfileRequestSchema>;
