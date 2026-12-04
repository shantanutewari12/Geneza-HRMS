"use server";

import { z } from "zod";
import {
    addCommentSchema,
    assignTicketSchema,
    cancelTicketSchema,
    createTicketSchema,
    listManageTicketsSchema,
    listMyTicketsSchema,
    ticketIdSchema,
    updateTicketStatusSchema,
} from "@/features/helpdesk/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    addHelpdeskComment,
    assignHelpdeskTicket,
    cancelHelpdeskTicket,
    createHelpdeskTicket,
    getHelpdeskTicket,
    listManageHelpdeskTickets,
    listMyHelpdeskTickets,
    updateHelpdeskTicketStatus,
} from "@/server/services/helpdesk";

export const listMyHelpdeskTicketsAction = secureAction({
    permission: ["helpdesk:create", "helpdesk:manage"],
    schema: listMyTicketsSchema,
    handler: ({ actor, input }) => listMyHelpdeskTickets({ actor, filter: input }),
});

export const listManageHelpdeskTicketsAction = secureAction({
    permission: "helpdesk:manage",
    schema: listManageTicketsSchema,
    handler: ({ actor, input }) => listManageHelpdeskTickets({ actor, filter: input }),
});

export const getHelpdeskTicketAction = secureAction({
    permission: ["helpdesk:create", "helpdesk:manage"],
    schema: ticketIdSchema,
    handler: ({ actor, input }) => getHelpdeskTicket({ actor, ticketId: input.ticketId }),
});

export const createHelpdeskTicketAction = secureAction({
    permission: ["helpdesk:create", "helpdesk:manage"],
    schema: createTicketSchema,
    handler: ({ actor, input }) => createHelpdeskTicket({ actor, input }),
});

export const addHelpdeskCommentAction = secureAction({
    permission: ["helpdesk:create", "helpdesk:manage"],
    schema: addCommentSchema,
    handler: ({ actor, input }) => addHelpdeskComment({ actor, input }),
});

export const assignHelpdeskTicketAction = secureAction({
    permission: "helpdesk:manage",
    schema: assignTicketSchema,
    handler: ({ actor, input }) => assignHelpdeskTicket({ actor, input }),
});

export const updateHelpdeskTicketStatusAction = secureAction({
    permission: ["helpdesk:create", "helpdesk:manage"],
    schema: updateTicketStatusSchema,
    handler: ({ actor, input }) => updateHelpdeskTicketStatus({ actor, input }),
});

export const cancelHelpdeskTicketAction = secureAction({
    permission: ["helpdesk:create", "helpdesk:manage"],
    schema: cancelTicketSchema,
    handler: ({ actor, input }) => cancelHelpdeskTicket({ actor, ticketId: input.ticketId }),
});

export const getHelpdeskDashboardCountsAction = secureAction({
    permission: ["helpdesk:create", "helpdesk:manage"],
    schema: z.object({}),
    handler: async ({ actor }) => {
        const { getHelpdeskDashboardCounts } = await import("@/server/services/helpdesk");
        return getHelpdeskDashboardCounts({ actor });
    },
});
