import { z } from "zod";
import { ALLOWED_PHOTO_CONTENT_TYPES, MAX_PHOTO_FILE_BYTES } from "@/features/id-card/constants";

export const employeeIdParamSchema = z.object({
    employeeId: z.uuid(),
});

export const updateBloodGroupSchema = z.object({
    employeeId: z.uuid(),
    bloodGroup: z
        .string()
        .trim()
        .max(16)
        .nullish()
        .transform((value) => (value ? value : null)),
});

export const uploadEmployeePhotoSchema = z.object({
    employeeId: z.uuid(),
    fileName: z.string().trim().min(1).max(200),
    contentType: z.enum(ALLOWED_PHOTO_CONTENT_TYPES),
    fileBase64: z
        .string()
        .min(1)
        .max(Math.ceil(MAX_PHOTO_FILE_BYTES * 1.4) + 100),
});

export type UpdateBloodGroupInput = z.input<typeof updateBloodGroupSchema>;
export type UploadEmployeePhotoInput = z.input<typeof uploadEmployeePhotoSchema>;
