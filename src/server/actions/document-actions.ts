"use server";

import { documentIdSchema, listDocumentsSchema, uploadDocumentSchema } from "@/features/documents/schemas";
import { secureAction } from "@/server/actions/secure";
import { deleteDocument, listDocuments, uploadDocument } from "@/server/services/documents";

export const listDocumentsAction = secureAction({
    permission: ["employee:view:self", "document:manage"],
    schema: listDocumentsSchema,
    handler: ({ actor, input }) => listDocuments({ actor, filter: input }),
});

export const uploadDocumentAction = secureAction({
    permission: ["employee:view:self", "document:manage"],
    schema: uploadDocumentSchema,
    handler: ({ actor, input }) => uploadDocument({ actor, input }),
});

export const deleteDocumentAction = secureAction({
    permission: "document:manage",
    schema: documentIdSchema,
    handler: async ({ actor, input }) => {
        await deleteDocument({ actor, documentId: input.documentId });
        return { documentId: input.documentId };
    },
});
