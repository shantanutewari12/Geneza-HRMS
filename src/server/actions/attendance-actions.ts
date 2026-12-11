"use server";

import { z } from "zod";
import { RateLimitedError } from "@/lib/errors";
import { createRateLimiter } from "@/lib/rate-limit";
import {
    correctionIdSchema,
    createHolidaySchema,
    holidayIdSchema,
    hrCorrectionSchema,
    listCorrectionsSchema,
    listFlaggedPunchesSchema,
    monthlyReportQuerySchema,
    monthQuerySchema,
    placeQuerySchema,
    punchIdSchema,
    punchSchema,
    requestCorrectionSchema,
    reviewCorrectionSchema,
    rosterQuerySchema,
    yearSchema,
} from "@/features/attendance/schemas";
import { secureAction } from "@/server/actions/secure";
import { resolvePlace } from "@/server/services/place-lookup";
import {
    cancelCorrection,
    createHoliday,
    deleteHoliday,
    exportMonthlyAttendanceCsv,
    getAttendanceMonth,
    getDailyRoster,
    getMonthlyReport,
    getTodayState,
    listCorrectionsForReview,
    listFlagged,
    listHolidays,
    listMyCorrections,
    recordHrCorrection,
    recordPunch,
    requestCorrection,
    reviewCorrection,
    reviewFlaggedPunch,
} from "@/server/services/attendance";

const TEAM_VIEW = ["attendance:view:team", "attendance:view:department", "attendance:view:all"] as const;
const MONTHLY_VIEW = [
    "attendance:view:self",
    "attendance:view:team",
    "attendance:view:department",
    "attendance:view:all",
] as const;

/** Clock in / clock out. Signing in never does this: attendance is only ever recorded by an explicit punch. */
export const punchAction = secureAction({
    permission: "attendance:punch",
    schema: punchSchema,
    handler: async ({ actor, input }) => {
        const { punch, duplicate } = await recordPunch({ actor, input, resolvePlace });
        return { punchId: punch.id, kind: punch.kind, punchedAt: punch.punchedAt, duplicate };
    },
});

/** Names the city and state of a position, for the "your location" line on the clock-in card. */
const placeLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 });
export const resolvePlaceAction = secureAction({
    permission: "attendance:punch",
    schema: placeQuerySchema,
    handler: async ({ actor, input }) => {
        if (!placeLimiter.check(actor.userId).allowed) throw new RateLimitedError();
        return { place: await resolvePlace(input.latitude, input.longitude) };
    },
});

export const getTodayAction = secureAction({
    permission: "attendance:view:self",
    schema: z.object({}),
    handler: ({ actor }) => getTodayState({ actor }),
});

export const getMonthAction = secureAction({
    permission: "attendance:view:self",
    schema: monthQuerySchema,
    handler: ({ actor, input }) => getAttendanceMonth({ actor, query: input }),
});

export const getRosterAction = secureAction({
    permission: TEAM_VIEW,
    schema: rosterQuerySchema,
    handler: ({ actor, input }) => getDailyRoster({ actor, query: input }),
});

export const getMonthlyReportAction = secureAction({
    permission: MONTHLY_VIEW,
    schema: monthlyReportQuerySchema,
    handler: ({ actor, input }) => getMonthlyReport({ actor, query: input }),
});

export const exportMonthlyAttendanceAction = secureAction({
    permission: MONTHLY_VIEW,
    schema: monthlyReportQuerySchema.omit({ page: true, pageSize: true }),
    handler: ({ actor, input }) => exportMonthlyAttendanceCsv({ actor, query: input }),
});

export const requestCorrectionAction = secureAction({
    permission: "attendance:request-correction",
    schema: requestCorrectionSchema,
    handler: async ({ actor, input }) => {
        const correction = await requestCorrection({ actor, input });
        return { correctionId: correction.id };
    },
});

export const cancelCorrectionAction = secureAction({
    permission: "attendance:request-correction",
    schema: correctionIdSchema,
    handler: async ({ actor, input }) => {
        await cancelCorrection({ actor, correctionId: input.correctionId });
        return null;
    },
});

export const getMyCorrectionsAction = secureAction({
    permission: "attendance:view:self",
    schema: listCorrectionsSchema,
    handler: ({ actor, input }) => listMyCorrections({ actor, filter: input }),
});

export const getCorrectionsForReviewAction = secureAction({
    permission: "attendance:correct",
    schema: listCorrectionsSchema,
    handler: ({ actor, input }) => listCorrectionsForReview({ actor, filter: input }),
});

export const reviewCorrectionAction = secureAction({
    permission: "attendance:correct",
    schema: reviewCorrectionSchema,
    handler: async ({ actor, input }) => {
        const correction = await reviewCorrection({ actor, input });
        return { correctionId: correction.id, status: correction.status };
    },
});

export const hrCorrectionAction = secureAction({
    permission: "attendance:correct",
    schema: hrCorrectionSchema,
    handler: async ({ actor, input }) => {
        const correction = await recordHrCorrection({ actor, input });
        return { correctionId: correction.id };
    },
});

export const getFlaggedPunchesAction = secureAction({
    permission: "attendance:correct",
    schema: listFlaggedPunchesSchema,
    handler: ({ actor, input }) => listFlagged({ actor, filter: input }),
});

export const reviewFlaggedPunchAction = secureAction({
    permission: "attendance:correct",
    schema: punchIdSchema,
    handler: async ({ actor, input }) => {
        await reviewFlaggedPunch({ actor, punchId: input.punchId });
        return null;
    },
});

export const getHolidaysAction = secureAction({
    permission: "attendance:view:self",
    schema: yearSchema,
    handler: ({ input }) => listHolidays({ year: input.year }),
});

export const createHolidayAction = secureAction({
    permission: "calendar:manage",
    schema: createHolidaySchema,
    handler: async ({ actor, input }) => {
        const holiday = await createHoliday({ actorUserId: actor.userId, input });
        return { holidayId: holiday.id };
    },
});

export const deleteHolidayAction = secureAction({
    permission: "calendar:manage",
    schema: holidayIdSchema,
    handler: async ({ actor, input }) => {
        await deleteHoliday({ actorUserId: actor.userId, holidayId: input.holidayId });
        return null;
    },
});
