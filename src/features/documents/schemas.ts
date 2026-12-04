import { z } from "zod";
import {
    ALLOWED_DOCUMENT_CONTENT_TYPES,
    DOCUMENT_CATEGORIES,
    MAX_DOCUMENT_FILE_BYTES,
} from "@/features/documents/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

export const listDocumentsSchema = z.object({
    employeeId: z.uuid().optional(),
    category: z.enum(DOCUMENT_CATEGORIES).optional(),
    ...pagination,
});

export const documentIdSchema = z.object({ documentId: z.uuid() });

export const uploadDocumentSchema = z.object({
    employeeId: z.uuid().optional(),
    category: z.enum(DOCUMENT_CATEGORIES),
    title: z.string().trim().min(1, "Enter a title").max(120),
    notes: z
        .string()
        .trim()
        .max(1000)
        .nullish()
        .transform((value) => (value ? value : null)),
    fileName: z.string().trim().min(1).max(200),
    contentType: z.enum(ALLOWED_DOCUMENT_CONTENT_TYPES),
    fileBase64: z
        .string()
        .min(1)
        .max(Math.ceil(MAX_DOCUMENT_FILE_BYTES * 1.4) + 100),
});

export type ListDocumentsInput = z.input<typeof listDocumentsSchema>;
export type UploadDocumentInput = z.input<typeof uploadDocumentSchema>;
