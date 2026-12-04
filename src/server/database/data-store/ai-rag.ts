import "server-only";
import { and, asc, count, desc, eq, type SQL } from "drizzle-orm";
import {
    aiConversationsTable,
    aiMessagesTable,
    aiPolicyChunksTable,
    aiPolicyDocumentsTable,
    type AiCitation,
} from "@/drizzle/schemas";
import type { AiDocumentStatus, AiMessageRole } from "@/features/ai-assistant/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type AiPolicyDocumentRecord = typeof aiPolicyDocumentsTable.$inferSelect;
export type NewAiPolicyDocument = typeof aiPolicyDocumentsTable.$inferInsert;
export type AiPolicyChunkRecord = typeof aiPolicyChunksTable.$inferSelect;
export type NewAiPolicyChunk = typeof aiPolicyChunksTable.$inferInsert;
export type AiConversationRecord = typeof aiConversationsTable.$inferSelect;
export type AiMessageRecord = typeof aiMessagesTable.$inferSelect;

export async function insertAiPolicyDocument(values: NewAiPolicyDocument, executor: Executor = db) {
    const [row] = await executor.insert(aiPolicyDocumentsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the AI policy document.");
    return row;
}

export async function findAiPolicyDocumentById(documentId: string, executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(aiPolicyDocumentsTable)
        .where(eq(aiPolicyDocumentsTable.id, documentId));
    return row ?? null;
}

export async function updateAiPolicyDocument(
    documentId: string,
    values: Partial<NewAiPolicyDocument>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(aiPolicyDocumentsTable)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(aiPolicyDocumentsTable.id, documentId))
        .returning();
    return row ?? null;
}

export async function deleteAiPolicyDocument(documentId: string, executor: Executor = db) {
    const [row] = await executor
        .delete(aiPolicyDocumentsTable)
        .where(eq(aiPolicyDocumentsTable.id, documentId))
        .returning();
    return row ?? null;
}

export async function listAiPolicyDocuments(
    filter: { status?: AiDocumentStatus; offset: number; limit: number },
    executor: Executor = db,
) {
    const where: SQL | undefined = filter.status ? eq(aiPolicyDocumentsTable.status, filter.status) : undefined;
    const [items, totalRow] = await Promise.all([
        executor
            .select()
            .from(aiPolicyDocumentsTable)
            .where(where)
            .orderBy(desc(aiPolicyDocumentsTable.createdAt))
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ value: count() }).from(aiPolicyDocumentsTable).where(where),
    ]);
    return { items, total: Number(totalRow[0]?.value ?? 0) };
}

export async function deleteChunksForDocument(documentId: string, executor: Executor = db) {
    await executor.delete(aiPolicyChunksTable).where(eq(aiPolicyChunksTable.documentId, documentId));
}

export async function insertAiPolicyChunks(values: NewAiPolicyChunk[], executor: Executor = db) {
    if (values.length === 0) return [];
    return executor.insert(aiPolicyChunksTable).values(values).returning();
}

export type IndexedChunkRow = {
    id: string;
    documentId: string;
    documentTitle: string;
    chunkIndex: number;
    content: string;
    heading: string | null;
    embedding: number[];
};

/** All chunks belonging to INDEXED (non-archived) policy documents. */
export async function listIndexedPolicyChunks(executor: Executor = db): Promise<IndexedChunkRow[]> {
    const rows = await executor
        .select({
            id: aiPolicyChunksTable.id,
            documentId: aiPolicyChunksTable.documentId,
            documentTitle: aiPolicyDocumentsTable.title,
            chunkIndex: aiPolicyChunksTable.chunkIndex,
            content: aiPolicyChunksTable.content,
            heading: aiPolicyChunksTable.heading,
            embedding: aiPolicyChunksTable.embedding,
        })
        .from(aiPolicyChunksTable)
        .innerJoin(aiPolicyDocumentsTable, eq(aiPolicyChunksTable.documentId, aiPolicyDocumentsTable.id))
        .where(eq(aiPolicyDocumentsTable.status, "INDEXED"));

    return rows.map((row) => ({
        ...row,
        embedding: Array.isArray(row.embedding) ? row.embedding.map(Number) : [],
    }));
}

export async function insertAiConversation(
    values: typeof aiConversationsTable.$inferInsert,
    executor: Executor = db,
) {
    const [row] = await executor.insert(aiConversationsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the conversation.");
    return row;
}

export async function findAiConversationById(conversationId: string, executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(aiConversationsTable)
        .where(eq(aiConversationsTable.id, conversationId));
    return row ?? null;
}

export async function listAiConversationsForUser(
    userId: string,
    filter: { offset: number; limit: number },
    executor: Executor = db,
) {
    const where = eq(aiConversationsTable.userId, userId);
    const [items, totalRow] = await Promise.all([
        executor
            .select()
            .from(aiConversationsTable)
            .where(where)
            .orderBy(desc(aiConversationsTable.updatedAt))
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ value: count() }).from(aiConversationsTable).where(where),
    ]);
    return { items, total: Number(totalRow[0]?.value ?? 0) };
}

export async function touchAiConversation(conversationId: string, executor: Executor = db) {
    await executor
        .update(aiConversationsTable)
        .set({ updatedAt: new Date() })
        .where(eq(aiConversationsTable.id, conversationId));
}

export async function insertAiMessage(
    values: {
        conversationId: string;
        role: AiMessageRole;
        content: string;
        citations?: AiCitation[] | null;
    },
    executor: Executor = db,
) {
    const [row] = await executor
        .insert(aiMessagesTable)
        .values({
            conversationId: values.conversationId,
            role: values.role,
            content: values.content,
            citations: values.citations ?? null,
        })
        .returning();
    if (!row) throw new Error("Failed to create the message.");
    return row;
}

export async function listAiMessages(
    conversationId: string,
    executor: Executor = db,
): Promise<AiMessageRecord[]> {
    return executor
        .select()
        .from(aiMessagesTable)
        .where(eq(aiMessagesTable.conversationId, conversationId))
        .orderBy(asc(aiMessagesTable.createdAt));
}

export async function countIndexedPolicyDocuments(executor: Executor = db) {
    const [row] = await executor
        .select({ value: count() })
        .from(aiPolicyDocumentsTable)
        .where(and(eq(aiPolicyDocumentsTable.status, "INDEXED")));
    return Number(row?.value ?? 0);
}
