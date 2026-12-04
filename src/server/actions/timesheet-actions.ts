"use server";

import { z } from "zod";
import {
    createGroupSchema,
    createPeriodSchema,
    decideTimesheetSchema,
    entryIdSchema,
    listGroupsSchema,
    listMyEntriesSchema,
    listPeriodsSchema,
    listTimesheetsForReviewSchema,
    periodIdSchema,
    periodQuerySchema,
    submitTimesheetSchema,
    timesheetEntrySchema,
    updateGroupSchema,
    updateTimesheetEntrySchema,
} from "@/features/timesheets/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    closePeriod,
    createGroup,
    createPeriod,
    createTimesheetEntry,
    decideTimesheet,
    getMyTimesheet,
    getTimesheetEntry,
    getTimesheetSnapshot,
    listGroups,
    listMyEntries,
    listOpenPeriodsForEmployee,
    listPeriods,
    listTimesheetsForReview,
    removeTimesheetEntry,
    submitTimesheet,
    updateGroup,
    updateTimesheetEntry,
} from "@/server/services/timesheets";

const TIMESHEET_APPROVE = [
    "timesheet:approve:delegated",
    "timesheet:approve:team",
    "timesheet:approve:department",
    "timesheet:approve:all",
] as const;

export const getOpenPeriodsAction = secureAction({
    permission: "timesheet:view:self",
    schema: z.object({}),
    handler: ({ actor }) => listOpenPeriodsForEmployee({ actor }),
});

export const getMyTimesheetAction = secureAction({
    permission: "timesheet:view:self",
    schema: periodQuerySchema,
    handler: ({ actor, input }) => getMyTimesheet({ actor, periodId: input.periodId }),
});

export const getMyEntriesAction = secureAction({
    permission: "timesheet:view:self",
    schema: listMyEntriesSchema,
    handler: ({ actor, input }) => listMyEntries({ actor, filter: input }),
});

export const getTimesheetEntryAction = secureAction({
    permission: "timesheet:view:self",
    schema: entryIdSchema,
    handler: ({ actor, input }) => getTimesheetEntry({ actor, entryId: input.entryId }),
});

export const createTimesheetEntryAction = secureAction({
    permission: "timesheet:submit",
    schema: timesheetEntrySchema,
    handler: async ({ actor, input }) => {
        const entry = await createTimesheetEntry({ actor, input });
        return { entryId: entry.id, workMinutes: entry.workMinutes };
    },
});

export const updateTimesheetEntryAction = secureAction({
    permission: "timesheet:submit",
    schema: updateTimesheetEntrySchema,
    handler: async ({ actor, input }) => {
        const entry = await updateTimesheetEntry({ actor, input });
        return { entryId: entry.id, workMinutes: entry.workMinutes };
    },
});

export const deleteTimesheetEntryAction = secureAction({
    permission: "timesheet:submit",
    schema: entryIdSchema,
    handler: async ({ actor, input }) => removeTimesheetEntry({ actor, entryId: input.entryId }),
});

export const submitTimesheetAction = secureAction({
    permission: "timesheet:submit",
    schema: submitTimesheetSchema,
    handler: async ({ actor, input }) => {
        const sheet = await submitTimesheet({ actor, periodId: input.periodId });
        return { timesheetId: sheet.id, status: sheet.status };
    },
});

export const getTimesheetSnapshotAction = secureAction({
    permission: "timesheet:view:self",
    schema: z.object({}),
    handler: ({ actor }) => getTimesheetSnapshot({ actor }),
});

export const getPeriodsAction = secureAction({
    permission: ["timesheet:manage", "timesheet:view:self"],
    schema: listPeriodsSchema,
    handler: ({ actor, input }) => listPeriods({ actor, filter: input }),
});

export const createPeriodAction = secureAction({
    permission: "timesheet:manage",
    schema: createPeriodSchema,
    handler: async ({ actor, input }) => {
        const period = await createPeriod({ actor, input });
        return { periodId: period.id, label: period.label };
    },
});

export const closePeriodAction = secureAction({
    permission: "timesheet:manage",
    schema: periodIdSchema,
    handler: async ({ actor, input }) => {
        const period = await closePeriod({ actor, periodId: input.periodId });
        return { periodId: period.id, status: period.status };
    },
});

export const getGroupsAction = secureAction({
    permission: ["timesheet:manage", "timesheet:submit", "timesheet:view:self"],
    schema: listGroupsSchema,
    handler: ({ actor, input }) => listGroups({ actor, activeOnly: input.activeOnly }),
});

export const createGroupAction = secureAction({
    permission: "timesheet:manage",
    schema: createGroupSchema,
    handler: async ({ actor, input }) => {
        const group = await createGroup({ actor, input });
        return { groupId: group.id };
    },
});

export const updateGroupAction = secureAction({
    permission: "timesheet:manage",
    schema: updateGroupSchema,
    handler: async ({ actor, input }) => {
        const group = await updateGroup({ actor, input });
        return { groupId: group.id };
    },
});

export const getTimesheetsForReviewAction = secureAction({
    permission: TIMESHEET_APPROVE,
    schema: listTimesheetsForReviewSchema,
    handler: ({ actor, input }) => listTimesheetsForReview({ actor, filter: input }),
});

export const decideTimesheetAction = secureAction({
    permission: TIMESHEET_APPROVE,
    schema: decideTimesheetSchema,
    handler: async ({ actor, input }) => {
        const sheet = await decideTimesheet({ actor, input });
        return { timesheetId: sheet.id, status: sheet.status };
    },
});
