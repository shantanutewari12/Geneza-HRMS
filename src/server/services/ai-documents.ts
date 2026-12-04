import "server-only";
import { randomUUID } from "node:crypto";
import type { listAiDocumentsSchema, uploadAiDocumentSchema } from "@/features/ai-assistant/schemas";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { chunkPolicyText } from "@/server/ai/chunk";
import { embedTexts } from "@/server/ai/embed";
import { assertValidAiPolicyFile, extractTextFromPolicyFile } from "@/server/ai/extract-text";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import {
    deleteAiPolicyDocument,
    deleteChunksForDocument,
    findAiPolicyDocumentById,
    insertAiPolicyChunks,
    insertAiPolicyDocument,
    listAiPolicyDocuments,
    updateAiPolicyDocument,
} from "@/server/database/data-store/ai-rag";
import { decodeBase64File } from "@/server/storage/file-validation";
import { getLocalStorage } from "@/server/storage/local-storage";
import type { z } from "zod";

type UploadData = z.output<typeof uploadAiDocumentSchema>;
type ListInput = z.output<typeof listAiDocumentsSchema>;

function canManage(actor: Actor) {
    return actor.permissions.has("ai:manage-documents");
}

function toDocumentView(row: NonNullable<Awaited<ReturnType<typeof findAiPolicyDocumentById>>>) {
    return {
        id: row.id,
        title: row.title,
        description: row.description,
        fileName: row.fileName,
        fileSize: row.fileSize,
        contentType: row.contentType,
        status: row.status,
        chunkCount: row.chunkCount,
        errorMessage: row.errorMessage,
        uploadedByUserId: row.uploadedByUserId,
        indexedAt: row.indexedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}

async function indexDocument(documentId: string) {
    const document = await findAiPolicyDocumentById(documentId);
    if (!document) throw new NotFoundError("Policy document not found.");

    await updateAiPolicyDocument(documentId, { status: "PENDING", errorMessage: null });

    try {
        const buffer = await getLocalStorage().get(document.fileKey);
        const text = await extractTextFromPolicyFile({ buffer, contentType: document.contentType });
        const chunks = chunkPolicyText(text);
        if (chunks.length === 0) {
            throw new Error("No extractable text was found in the document.");
        }

        const embeddings = await embedTexts(chunks.map((chunk) => chunk.content));
        await deleteChunksForDocument(documentId);
        await insertAiPolicyChunks(
            chunks.map((chunk, index) => ({
                documentId,
                chunkIndex: chunk.chunkIndex,
                content: chunk.content,
                heading: chunk.heading,
                pageNumber: null,
                tokenEstimate: chunk.tokenEstimate,
                embedding: embeddings[index]!,
            })),
        );

        const updated = await updateAiPolicyDocument(documentId, {
            status: "INDEXED",
            chunkCount: chunks.length,
            errorMessage: null,
            indexedAt: new Date(),
        });
        return updated!;
    } catch (error) {
        const message = error instanceof Error ? error.message : "Indexing failed.";
        const failed = await updateAiPolicyDocument(documentId, {
            status: "FAILED",
            errorMessage: message.slice(0, 500),
            chunkCount: 0,
            indexedAt: null,
        });
        await deleteChunksForDocument(documentId).catch(() => undefined);
        return failed!;
    }
}

export async function uploadAiPolicyDocument({ actor, input }: { actor: Actor; input: UploadData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage AI policy documents.");

    const buffer = decodeBase64File(input.fileBase64);
    const { safeName, contentType, extension } = assertValidAiPolicyFile({
        buffer,
        fileName: input.fileName,
        contentType: input.contentType,
        size: buffer.byteLength,
    });

    const documentId = randomUUID();
    const fileKey = `ai-policies/${documentId}/${randomUUID()}${extension}`;
    const storage = getLocalStorage();
    await storage.put(fileKey, buffer);

    try {
        const row = await insertAiPolicyDocument({
            id: documentId,
            title: input.title,
            description: input.description,
            fileKey,
            fileName: safeName,
            fileSize: buffer.byteLength,
            contentType,
            status: "PENDING",
            chunkCount: 0,
            uploadedByUserId: actor.userId,
        });

        const indexed = await indexDocument(row.id);

        await writeAuditLog({
            actorUserId: actor.userId,
            action: "AI_POLICY_DOCUMENT_UPLOADED",
            entityType: "ai_policy_document",
            entityId: row.id,
            after: { title: row.title, fileName: safeName, status: indexed.status, chunkCount: indexed.chunkCount },
        });

        return toDocumentView(indexed);
    } catch (error) {
        await storage.delete(fileKey).catch(() => undefined);
        throw error;
    }
}

export async function listAiPolicyDocumentsForManage({ actor, filter }: { actor: Actor; filter: ListInput }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage AI policy documents.");
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listAiPolicyDocuments({
        status: filter.status,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map(toDocumentView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function reindexAiPolicyDocument({ actor, documentId }: { actor: Actor; documentId: string }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage AI policy documents.");
    const existing = await findAiPolicyDocumentById(documentId);
    if (!existing) throw new NotFoundError("Policy document not found.");
    if (existing.status === "ARCHIVED") {
        throw new ForbiddenError(
            "Archived documents cannot be reindexed. Restore is not supported — re-upload instead.",
        );
    }

    const indexed = await indexDocument(documentId);
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "AI_POLICY_DOCUMENT_REINDEXED",
        entityType: "ai_policy_document",
        entityId: documentId,
        after: { status: indexed.status, chunkCount: indexed.chunkCount, errorMessage: indexed.errorMessage },
    });
    return toDocumentView(indexed);
}

export async function archiveAiPolicyDocument({ actor, documentId }: { actor: Actor; documentId: string }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage AI policy documents.");
    const existing = await findAiPolicyDocumentById(documentId);
    if (!existing) throw new NotFoundError("Policy document not found.");

    await deleteChunksForDocument(documentId);
    const archived = await updateAiPolicyDocument(documentId, {
        status: "ARCHIVED",
        chunkCount: 0,
        indexedAt: null,
        errorMessage: null,
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "AI_POLICY_DOCUMENT_ARCHIVED",
        entityType: "ai_policy_document",
        entityId: documentId,
        before: { status: existing.status },
        after: { status: "ARCHIVED" },
    });

    return toDocumentView(archived!);
}

export async function deleteAiPolicyDocumentFully({ actor, documentId }: { actor: Actor; documentId: string }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage AI policy documents.");
    const existing = await findAiPolicyDocumentById(documentId);
    if (!existing) throw new NotFoundError("Policy document not found.");

    await deleteAiPolicyDocument(documentId);
    await getLocalStorage()
        .delete(existing.fileKey)
        .catch(() => undefined);

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "AI_POLICY_DOCUMENT_DELETED",
        entityType: "ai_policy_document",
        entityId: documentId,
        before: { title: existing.title, fileName: existing.fileName, status: existing.status },
    });

    return { ok: true as const };
}
