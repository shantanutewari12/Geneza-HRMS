"use server";

import { z } from "zod";
import {
    adjustBalanceSchema,
    applyLeaveSchema,
    balanceOverviewSchema,
    carryForwardSchema,
    createLeaveTypeSchema,
    decideLeaveSchema,
    hrRecordLeaveSchema,
    leaveCalendarQuerySchema,
    leaveRequestIdSchema,
    listLeavesSchema,
    previewLeaveSchema,
    updateLeaveTypeSchema,
} from "@/features/leave/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    adjustBalance,
    applyForLeave,
    cancelLeave,
    createLeaveType,
    decideLeave,
    getBalanceOverview,
    getLeaveCalendar,
    getLeaveSnapshot,
    getMyBalances,
    listLeavesForReview,
    listLeaveTypes,
    listMyLeaves,
    previewLeave,
    recordLeaveForEmployee,
    runCarryForward,
    updateLeaveType,
} from "@/server/services/leave";

const APPROVE = [
    "leave:approve:delegated",
    "leave:approve:team",
    "leave:approve:department",
    "leave:approve:all",
] as const;
const TEAM_VIEW = ["leave:view:team", "leave:view:department", "leave:view:all"] as const;

// Applying and cancelling are never queued offline: a request that cannot be checked against the balance and the
// approver's rules at the moment it is sent should not look like it was sent.
export const applyLeaveAction = secureAction({
    permission: "leave:apply",
    schema: applyLeaveSchema,
    handler: async ({ actor, input }) => {
        const request = await applyForLeave({ actor, input });
        return { requestId: request.id, days: request.days };
    },
});

export const previewLeaveAction = secureAction({
    permission: "leave:apply",
    schema: previewLeaveSchema,
    handler: ({ actor, input }) => previewLeave({ actor, input }),
});

export const cancelLeaveAction = secureAction({
    permission: ["leave:apply", "leave:override"],
    schema: leaveRequestIdSchema,
    handler: async ({ actor, input }) => {
        await cancelLeave({ actor, requestId: input.requestId });
        return null;
    },
});

export const getMyBalancesAction = secureAction({
    permission: "leave:view:self",
    schema: z.object({ year: z.number().int().optional() }),
    handler: ({ actor, input }) => getMyBalances({ actor, year: input.year }),
});

export const getMyLeavesAction = secureAction({
    permission: "leave:view:self",
    schema: listLeavesSchema,
    handler: ({ actor, input }) => listMyLeaves({ actor, filter: input }),
});

export const getLeaveCalendarAction = secureAction({
    permission: "leave:view:self",
    schema: leaveCalendarQuerySchema,
    handler: ({ actor, input }) => getLeaveCalendar({ actor, query: input }),
});

export const getLeaveSnapshotAction = secureAction({
    permission: "leave:view:self",
    schema: z.object({}),
    handler: ({ actor }) => getLeaveSnapshot({ actor }),
});

export const getLeavesForReviewAction = secureAction({
    permission: APPROVE,
    schema: listLeavesSchema,
    handler: ({ actor, input }) => listLeavesForReview({ actor, filter: input }),
});

export const decideLeaveAction = secureAction({
    permission: APPROVE,
    schema: decideLeaveSchema,
    handler: async ({ actor, input }) => {
        const request = await decideLeave({ actor, input });
        return { requestId: request.id, status: request.status };
    },
});

export const getBalanceOverviewAction = secureAction({
    permission: TEAM_VIEW,
    schema: balanceOverviewSchema,
    handler: ({ actor, input }) => getBalanceOverview({ actor, query: input }),
});

export const getLeaveTypesAction = secureAction({
    permission: "leave:manage-types",
    schema: z.object({}),
    handler: () => listLeaveTypes(),
});

export const createLeaveTypeAction = secureAction({
    permission: "leave:manage-types",
    schema: createLeaveTypeSchema,
    handler: async ({ actor, input }) => {
        const type = await createLeaveType({ actor, input });
        return { leaveTypeId: type.id };
    },
});

export const updateLeaveTypeAction = secureAction({
    permission: "leave:manage-types",
    schema: updateLeaveTypeSchema,
    handler: async ({ actor, input }) => {
        const type = await updateLeaveType({ actor, input });
        return { leaveTypeId: type.id };
    },
});

export const recordLeaveAction = secureAction({
    permission: "leave:override",
    schema: hrRecordLeaveSchema,
    handler: async ({ actor, input }) => {
        const request = await recordLeaveForEmployee({ actor, input });
        return { requestId: request.id, days: request.days };
    },
});

export const adjustBalanceAction = secureAction({
    permission: "leave:override",
    schema: adjustBalanceSchema,
    handler: async ({ actor, input }) => {
        await adjustBalance({ actor, input });
        return null;
    },
});

export const carryForwardAction = secureAction({
    permission: "leave:override",
    schema: carryForwardSchema,
    handler: ({ actor, input }) => runCarryForward({ actor, input }),
});
