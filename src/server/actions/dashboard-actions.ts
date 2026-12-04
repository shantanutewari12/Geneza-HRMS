"use server";

import { z } from "zod";
import { emptyDashboardSchema, listApprovalsSchema } from "@/features/dashboard/schemas";
import { secureAction } from "@/server/actions/secure";
import { getApprovalQueueSummary, getDashboardOverview, getTeamOverview } from "@/server/services/dashboard";

const APPROVAL_PERMS = [
    "leave:approve:delegated",
    "leave:approve:team",
    "leave:approve:department",
    "leave:approve:all",
    "timesheet:approve:delegated",
    "timesheet:approve:team",
    "timesheet:approve:department",
    "timesheet:approve:all",
    "employee:manage",
    "attendance:correct",
] as const;

const TEAM_PERMS = [
    "employee:view:team",
    "employee:view:department",
    "employee:view:all",
    "attendance:view:team",
    "attendance:view:department",
    "attendance:view:all",
] as const;

export const getDashboardOverviewAction = secureAction({
    schema: emptyDashboardSchema,
    handler: ({ actor }) => getDashboardOverview({ actor }),
});

export const getApprovalQueueSummaryAction = secureAction({
    permission: APPROVAL_PERMS,
    schema: listApprovalsSchema,
    handler: ({ actor }) => getApprovalQueueSummary({ actor }),
});

export const getTeamOverviewAction = secureAction({
    permission: TEAM_PERMS,
    schema: z.object({}),
    handler: ({ actor }) => getTeamOverview({ actor }),
});
