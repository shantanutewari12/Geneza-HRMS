import { sql } from "drizzle-orm";
import {
    check,
    index,
    integer,
    jsonb,
    pgTable,
    text,
    timestamp,
    uuid,
} from "drizzle-orm/pg-core";
import { aiDocumentStatusEnum, aiMessageRoleEnum } from "./enums";
import { id, timestamps } from "./shared";
import { usersTable } from "./users";

/**
 * Embedding storage: jsonb float[384] for PGlite + Postgres portability.
 * Docker uses pgvector; CREATE EXTENSION vector runs in migration 0016 for future
 * SQL distance ops. Retrieval falls back to JS cosine over jsonb when vector ops
 * are unavailable (Vitest/PGlite).
 */
export type AiCitation = {
    documentId: string;
    title: string;
    chunkIndex: number;
    heading?: string | null;
    excerpt?: string | null;
};

export const aiPolicyDocumentsTable = pgTable(
    "ai_policy_documents",
    {
        id,
        title: text().notNull(),
        description: text(),
        fileKey: text().notNull(),
        fileName: text().notNull(),
        fileSize: integer().notNull(),
        contentType: text().notNull(),
        status: aiDocumentStatusEnum().notNull().default("PENDING"),
        chunkCount: integer().notNull().default(0),
        errorMessage: text(),
        uploadedByUserId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "restrict", onUpdate: "cascade" }),
        indexedAt: timestamp({ withTimezone: true }),
        ...timestamps,
    },
    (table) => [
        check("ai_policy_documents_file_size_positive", sql`${table.fileSize} > 0`),
        check("ai_policy_documents_chunk_count_nonneg", sql`${table.chunkCount} >= 0`),
        index("ai_policy_documents_status_idx").on(table.status),
    ],
);

export const aiPolicyChunksTable = pgTable(
    "ai_policy_chunks",
    {
        id,
        documentId: uuid()
            .notNull()
            .references(() => aiPolicyDocumentsTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        chunkIndex: integer().notNull(),
        content: text().notNull(),
        heading: text(),
        pageNumber: integer(),
        tokenEstimate: integer(),
        /** Float array length 384 (MiniLM-L6-v2). Stored as jsonb for PGlite compatibility. */
        embedding: jsonb().$type<number[]>().notNull(),
        ...timestamps,
    },
    (table) => [
        index("ai_policy_chunks_document_idx").on(table.documentId),
        check("ai_policy_chunks_chunk_index_nonneg", sql`${table.chunkIndex} >= 0`),
    ],
);

export const aiConversationsTable = pgTable(
    "ai_conversations",
    {
        id,
        userId: uuid()
            .notNull()
            .references(() => usersTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        title: text(),
        ...timestamps,
    },
    (table) => [index("ai_conversations_user_idx").on(table.userId)],
);

export const aiMessagesTable = pgTable(
    "ai_messages",
    {
        id,
        conversationId: uuid()
            .notNull()
            .references(() => aiConversationsTable.id, { onDelete: "cascade", onUpdate: "cascade" }),
        role: aiMessageRoleEnum().notNull(),
        content: text().notNull(),
        citations: jsonb().$type<AiCitation[] | null>(),
        ...timestamps,
    },
    (table) => [index("ai_messages_conversation_idx").on(table.conversationId)],
);
