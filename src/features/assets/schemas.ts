import { z } from "zod";
import { ASSET_CATEGORIES, ASSET_STATUSES } from "@/features/assets/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

export const listMyAssetsSchema = z.object({
    currentOnly: z.boolean().optional(),
    ...pagination,
});

export const listAssetsSchema = z.object({
    status: z.enum(ASSET_STATUSES).optional(),
    category: z.enum(ASSET_CATEGORIES).optional(),
    search: z.string().trim().max(80).optional(),
    ...pagination,
});

export const assetIdSchema = z.object({ assetId: z.uuid() });

export const createAssetSchema = z.object({
    assetTag: z.string().trim().min(1, "Enter an asset tag").max(40),
    name: z.string().trim().min(1, "Enter a name").max(120),
    category: z.enum(ASSET_CATEGORIES),
    serialNumber: z
        .string()
        .trim()
        .max(80)
        .nullish()
        .transform((value) => (value ? value : null)),
    notes: z
        .string()
        .trim()
        .max(2000)
        .nullish()
        .transform((value) => (value ? value : null)),
    status: z.enum(["AVAILABLE", "MAINTENANCE", "RETIRED"]).optional().default("AVAILABLE"),
});

export const updateAssetSchema = z.object({
    assetId: z.uuid(),
    name: z.string().trim().min(1).max(120).optional(),
    category: z.enum(ASSET_CATEGORIES).optional(),
    serialNumber: z
        .string()
        .trim()
        .max(80)
        .nullish()
        .transform((value) => (value === undefined ? undefined : value ? value : null)),
    notes: z
        .string()
        .trim()
        .max(2000)
        .nullish()
        .transform((value) => (value === undefined ? undefined : value ? value : null)),
    status: z.enum(["AVAILABLE", "MAINTENANCE", "RETIRED"]).optional(),
});

export const assignAssetSchema = z.object({
    assetId: z.uuid(),
    employeeId: z.uuid(),
});

export const returnAssetSchema = z.object({
    assignmentId: z.uuid(),
    conditionNote: z
        .string()
        .trim()
        .max(2000)
        .nullish()
        .transform((value) => (value ? value : null)),
});

export type ListMyAssetsInput = z.input<typeof listMyAssetsSchema>;
export type ListAssetsInput = z.input<typeof listAssetsSchema>;
export type CreateAssetInput = z.input<typeof createAssetSchema>;
export type UpdateAssetInput = z.input<typeof updateAssetSchema>;
export type AssignAssetInput = z.input<typeof assignAssetSchema>;
export type ReturnAssetInput = z.input<typeof returnAssetSchema>;
