import { z } from "zod";
import {
    AI_DOCUMENT_STATUSES,
    ALLOWED_AI_POLICY_CONTENT_TYPES,
    MAX_AI_POLICY_FILE_BYTES,
} from "@/features/ai-assistant/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

export const listAiDocumentsSchema = z.object({
    status: z.enum(AI_DOCUMENT_STATUSES).optional(),
    ...pagination,
});

export const aiDocumentIdSchema = z.object({ documentId: z.uuid() });

export const uploadAiDocumentSchema = z.object({
    title: z.string().trim().min(1, "Enter a title").max(160),
    description: z
        .string()
        .trim()
        .max(2000)
        .nullish()
        .transform((value) => (value ? value : null)),
    fileName: z.string().trim().min(1).max(200),
    contentType: z.enum(ALLOWED_AI_POLICY_CONTENT_TYPES),
    fileBase64: z
        .string()
        .min(1)
        .max(Math.ceil(MAX_AI_POLICY_FILE_BYTES * 1.4) + 100),
});

export const listConversationsSchema = z.object({
    ...pagination,
});

export const conversationIdSchema = z.object({ conversationId: z.uuid() });

export const askAiSchema = z.object({
    question: z.string().trim().min(1, "Enter a question").max(2000),
    conversationId: z.uuid().optional(),
});

export type ListAiDocumentsInput = z.input<typeof listAiDocumentsSchema>;
export type UploadAiDocumentInput = z.input<typeof uploadAiDocumentSchema>;
export type ListConversationsInput = z.input<typeof listConversationsSchema>;
export type AskAiInput = z.input<typeof askAiSchema>;
