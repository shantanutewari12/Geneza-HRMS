import { z } from "zod";
import { HELPDESK_CATEGORIES, HELPDESK_PRIORITIES, HELPDESK_STATUSES } from "@/features/helpdesk/constants";

const pagination = {
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
};

export const listMyTicketsSchema = z.object({
    status: z.enum(HELPDESK_STATUSES).optional(),
    ...pagination,
});

export const listManageTicketsSchema = z.object({
    status: z.enum(HELPDESK_STATUSES).optional(),
    category: z.enum(HELPDESK_CATEGORIES).optional(),
    priority: z.enum(HELPDESK_PRIORITIES).optional(),
    ...pagination,
});

export const ticketIdSchema = z.object({ ticketId: z.uuid() });

export const createTicketSchema = z.object({
    category: z.enum(HELPDESK_CATEGORIES),
    title: z.string().trim().min(1, "Enter a title").max(160),
    description: z.string().trim().min(1, "Describe the issue").max(10_000),
    priority: z.enum(HELPDESK_PRIORITIES).default("MEDIUM"),
});

export const addCommentSchema = z.object({
    ticketId: z.uuid(),
    body: z.string().trim().min(1, "Enter a comment").max(5000),
    isInternal: z.boolean().optional().default(false),
});

export const assignTicketSchema = z.object({
    ticketId: z.uuid(),
    /** Pass null to clear. Omit / use assignToSelf to claim the ticket. */
    assigneeUserId: z.uuid().nullable().optional(),
    assignToSelf: z.boolean().optional(),
});

export const updateTicketStatusSchema = z.object({
    ticketId: z.uuid(),
    status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", "CANCELLED"]),
    resolutionNote: z
        .string()
        .trim()
        .max(5000)
        .nullish()
        .transform((value) => (value ? value : null)),
});

export const cancelTicketSchema = ticketIdSchema;

export type ListMyTicketsInput = z.input<typeof listMyTicketsSchema>;
export type ListManageTicketsInput = z.input<typeof listManageTicketsSchema>;
export type CreateTicketInput = z.input<typeof createTicketSchema>;
export type AddCommentInput = z.input<typeof addCommentSchema>;
export type AssignTicketInput = z.input<typeof assignTicketSchema>;
export type UpdateTicketStatusInput = z.input<typeof updateTicketStatusSchema>;
