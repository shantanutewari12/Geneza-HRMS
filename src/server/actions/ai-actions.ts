"use server";

import {
    aiDocumentIdSchema,
    askAiSchema,
    conversationIdSchema,
    listAiDocumentsSchema,
    listConversationsSchema,
    uploadAiDocumentSchema,
} from "@/features/ai-assistant/schemas";
import { secureAction } from "@/server/actions/secure";
import { askAiAssistant, getAiConversationThread, listAiConversations } from "@/server/services/ai-assistant";
import {
    archiveAiPolicyDocument,
    deleteAiPolicyDocumentFully,
    listAiPolicyDocumentsForManage,
    reindexAiPolicyDocument,
    uploadAiPolicyDocument,
} from "@/server/services/ai-documents";

export const listAiConversationsAction = secureAction({
    permission: "ai:ask",
    schema: listConversationsSchema,
    handler: ({ actor, input }) => listAiConversations({ actor, filter: input }),
});

export const getAiConversationThreadAction = secureAction({
    permission: "ai:ask",
    schema: conversationIdSchema,
    handler: ({ actor, input }) => getAiConversationThread({ actor, conversationId: input.conversationId }),
});

export const askAiAssistantAction = secureAction({
    permission: "ai:ask",
    schema: askAiSchema,
    handler: ({ actor, input }) => askAiAssistant({ actor, input }),
});

export const listAiDocumentsAction = secureAction({
    permission: "ai:manage-documents",
    schema: listAiDocumentsSchema,
    handler: ({ actor, input }) => listAiPolicyDocumentsForManage({ actor, filter: input }),
});

export const uploadAiDocumentAction = secureAction({
    permission: "ai:manage-documents",
    schema: uploadAiDocumentSchema,
    handler: ({ actor, input }) => uploadAiPolicyDocument({ actor, input }),
});

export const reindexAiDocumentAction = secureAction({
    permission: "ai:manage-documents",
    schema: aiDocumentIdSchema,
    handler: ({ actor, input }) => reindexAiPolicyDocument({ actor, documentId: input.documentId }),
});

export const archiveAiDocumentAction = secureAction({
    permission: "ai:manage-documents",
    schema: aiDocumentIdSchema,
    handler: ({ actor, input }) => archiveAiPolicyDocument({ actor, documentId: input.documentId }),
});

export const deleteAiDocumentAction = secureAction({
    permission: "ai:manage-documents",
    schema: aiDocumentIdSchema,
    handler: ({ actor, input }) => deleteAiPolicyDocumentFully({ actor, documentId: input.documentId }),
});
