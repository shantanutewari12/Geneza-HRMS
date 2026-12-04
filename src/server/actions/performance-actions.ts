"use server";

import {
    completeReviewSchema,
    createCycleSchema,
    createGoalSchema,
    getMyPerformanceSchema,
    listCyclesSchema,
    listGoalsSchema,
    listTeamPerformanceSchema,
    saveSelfReviewSchema,
    submitReviewSchema,
    updateCycleStatusSchema,
    updateGoalSchema,
} from "@/features/performance/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    completePerformanceReview,
    createGoal,
    createPerformanceCycle,
    getMyPerformance,
    listGoalsForActor,
    listPerformanceCyclesForActor,
    listTeamPerformance,
    saveSelfReview,
    submitSelfReview,
    updateGoal,
    updatePerformanceCycleStatus,
} from "@/server/services/performance";

export const listPerformanceCyclesAction = secureAction({
    permission: ["performance:view:self", "performance:manage", "employee:manage"],
    schema: listCyclesSchema,
    handler: ({ actor, input }) => listPerformanceCyclesForActor({ actor, filter: input }),
});

export const createPerformanceCycleAction = secureAction({
    permission: ["performance:manage", "employee:manage"],
    schema: createCycleSchema,
    handler: ({ actor, input }) => createPerformanceCycle({ actor, input }),
});

export const updatePerformanceCycleStatusAction = secureAction({
    permission: ["performance:manage", "employee:manage"],
    schema: updateCycleStatusSchema,
    handler: ({ actor, input }) => updatePerformanceCycleStatus({ actor, input }),
});

export const getMyPerformanceAction = secureAction({
    permission: ["performance:view:self", "performance:manage", "employee:manage"],
    schema: getMyPerformanceSchema,
    handler: ({ actor, input }) => getMyPerformance({ actor, filter: input }),
});

export const listTeamPerformanceAction = secureAction({
    permission: [
        "performance:manage",
        "employee:manage",
        "employee:view:team",
        "employee:view:department",
        "employee:view:all",
    ],
    schema: listTeamPerformanceSchema,
    handler: ({ actor, input }) => listTeamPerformance({ actor, filter: input }),
});

export const listGoalsAction = secureAction({
    permission: [
        "performance:view:self",
        "performance:manage",
        "employee:manage",
        "employee:view:team",
        "employee:view:department",
        "employee:view:all",
    ],
    schema: listGoalsSchema,
    handler: ({ actor, input }) => listGoalsForActor({ actor, filter: input }),
});

export const createGoalAction = secureAction({
    permission: ["performance:view:self", "performance:manage", "employee:manage"],
    schema: createGoalSchema,
    handler: ({ actor, input }) => createGoal({ actor, input }),
});

export const updateGoalAction = secureAction({
    permission: ["performance:view:self", "performance:manage", "employee:manage"],
    schema: updateGoalSchema,
    handler: ({ actor, input }) => updateGoal({ actor, input }),
});

export const saveSelfReviewAction = secureAction({
    permission: ["performance:view:self", "performance:manage", "employee:manage"],
    schema: saveSelfReviewSchema,
    handler: ({ actor, input }) => saveSelfReview({ actor, input }),
});

export const submitSelfReviewAction = secureAction({
    permission: ["performance:view:self", "performance:manage", "employee:manage"],
    schema: submitReviewSchema,
    handler: ({ actor, input }) => submitSelfReview({ actor, input }),
});

export const completePerformanceReviewAction = secureAction({
    permission: [
        "performance:manage",
        "employee:manage",
        "employee:view:team",
        "employee:view:department",
        "employee:view:all",
    ],
    schema: completeReviewSchema,
    handler: ({ actor, input }) => completePerformanceReview({ actor, input }),
});
