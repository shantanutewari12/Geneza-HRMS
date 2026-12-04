"use server";

import {
    calendarMonthSchema,
    companyEventIdSchema,
    createCompanyEventSchema,
    updateCompanyEventSchema,
} from "@/features/calendar/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    createCompanyEvent,
    getCompanyCalendarMonth,
    removeCompanyEvent,
    updateCompanyEvent,
} from "@/server/services/company-calendar";

export const getCompanyCalendarAction = secureAction({
    schema: calendarMonthSchema,
    handler: ({ actor, input }) => getCompanyCalendarMonth({ actor, input }),
});

export const createCompanyEventAction = secureAction({
    permission: "calendar:manage",
    schema: createCompanyEventSchema,
    handler: ({ actor, input }) => createCompanyEvent({ actor, input }),
});

export const updateCompanyEventAction = secureAction({
    permission: "calendar:manage",
    schema: updateCompanyEventSchema,
    handler: ({ actor, input }) => updateCompanyEvent({ actor, input }),
});

export const deleteCompanyEventAction = secureAction({
    permission: "calendar:manage",
    schema: companyEventIdSchema,
    handler: async ({ actor, input }) => {
        await removeCompanyEvent({ actor, eventId: input.eventId });
        return { eventId: input.eventId };
    },
});
