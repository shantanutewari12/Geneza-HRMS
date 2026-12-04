"use server";

import {
    decideProfileRequestSchema,
    listProfileRequestsSchema,
    profileRequestIdSchema,
    submitProfileChangeSchema,
} from "@/features/profile-requests/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    approveProfileChangeRequest,
    cancelProfileChangeRequest,
    listMyProfileRequests,
    listProfileRequestsForReview,
    rejectProfileChangeRequest,
    submitProfileChangeRequest,
} from "@/server/services/profile-requests";

export const listMyProfileRequestsAction = secureAction({
    permission: "employee:view:self",
    schema: listProfileRequestsSchema,
    handler: ({ actor, input }) => listMyProfileRequests({ actor, filter: input }),
});

export const listProfileRequestsManageAction = secureAction({
    permission: "employee:manage",
    schema: listProfileRequestsSchema,
    handler: ({ actor, input }) => listProfileRequestsForReview({ actor, filter: input }),
});

export const submitProfileChangeAction = secureAction({
    permission: "employee:view:self",
    schema: submitProfileChangeSchema,
    handler: ({ actor, input }) => submitProfileChangeRequest({ actor, input }),
});

export const cancelProfileChangeAction = secureAction({
    permission: "employee:view:self",
    schema: profileRequestIdSchema,
    handler: ({ actor, input }) => cancelProfileChangeRequest({ actor, requestId: input.requestId }),
});

export const approveProfileChangeAction = secureAction({
    permission: "employee:manage",
    schema: decideProfileRequestSchema,
    handler: ({ actor, input }) => approveProfileChangeRequest({ actor, input }),
});

export const rejectProfileChangeAction = secureAction({
    permission: "employee:manage",
    schema: decideProfileRequestSchema,
    handler: ({ actor, input }) => rejectProfileChangeRequest({ actor, input }),
});
