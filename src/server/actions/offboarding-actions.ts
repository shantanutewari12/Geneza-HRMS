"use server";

import { z } from "zod";
import {
    cancelOffboardingSchema,
    caseIdSchema,
    completeOffboardingSchema,
    initiateOffboardingSchema,
    listOffboardingCasesSchema,
    toggleOffboardingTaskSchema,
} from "@/features/offboarding/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    cancelOffboarding,
    completeOffboarding,
    getMyOffboarding,
    getOffboardingCase,
    initiateOffboarding,
    listOffboardingCasesForActor,
    toggleOffboardingTask,
} from "@/server/services/offboarding";

export const listOffboardingCasesAction = secureAction({
    permission: ["employee:manage", "onboarding:manage"],
    schema: listOffboardingCasesSchema,
    handler: ({ actor, input }) => listOffboardingCasesForActor({ actor, filter: input }),
});

export const getOffboardingCaseAction = secureAction({
    permission: ["employee:manage", "onboarding:manage"],
    schema: caseIdSchema,
    handler: ({ actor, input }) => getOffboardingCase({ actor, caseId: input.caseId }),
});

export const getMyOffboardingAction = secureAction({
    schema: z.object({}),
    handler: ({ actor }) => getMyOffboarding({ actor }),
});

export const initiateOffboardingAction = secureAction({
    permission: ["employee:manage", "onboarding:manage"],
    schema: initiateOffboardingSchema,
    handler: ({ actor, input }) => initiateOffboarding({ actor, input }),
});

export const toggleOffboardingTaskAction = secureAction({
    permission: ["employee:manage", "onboarding:manage"],
    schema: toggleOffboardingTaskSchema,
    handler: ({ actor, input }) => toggleOffboardingTask({ actor, input }),
});

export const completeOffboardingAction = secureAction({
    permission: ["employee:manage", "onboarding:manage"],
    schema: completeOffboardingSchema,
    handler: ({ actor, input }) => completeOffboarding({ actor, input }),
});

export const cancelOffboardingAction = secureAction({
    permission: ["employee:manage", "onboarding:manage"],
    schema: cancelOffboardingSchema,
    handler: ({ actor, input }) => cancelOffboarding({ actor, caseId: input.caseId }),
});
