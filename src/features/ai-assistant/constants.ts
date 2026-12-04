export const AI_DOCUMENT_STATUSES = ["PENDING", "INDEXED", "FAILED", "ARCHIVED"] as const;
export type AiDocumentStatus = (typeof AI_DOCUMENT_STATUSES)[number];
export const AI_DOCUMENT_STATUS_LABELS: Record<AiDocumentStatus, string> = {
    PENDING: "Pending",
    INDEXED: "Indexed",
    FAILED: "Failed",
    ARCHIVED: "Archived",
};

export const AI_MESSAGE_ROLES = ["user", "assistant", "system"] as const;
export type AiMessageRole = (typeof AI_MESSAGE_ROLES)[number];

/** MiniLM-L6-v2 output dimensionality. */
export const EMBEDDING_DIMENSIONS = 384;

export const MAX_AI_POLICY_FILE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_AI_POLICY_CONTENT_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
] as const;

export type AllowedAiPolicyContentType = (typeof ALLOWED_AI_POLICY_CONTENT_TYPES)[number];

/** ~500–800 char chunks with ~100 char overlap. */
export const CHUNK_TARGET_CHARS = 650;
export const CHUNK_OVERLAP_CHARS = 100;

/** Top-k chunks retrieved for each question. */
export const RETRIEVE_TOP_K = 5;

/**
 * Minimum cosine similarity for a chunk to be included in LLM context.
 * Mock hash embeddings score lower than MiniLM; keep this modest for both.
 */
export const RETRIEVE_MIN_SCORE = 0.22;

/** Conversation turns kept in the LLM prompt (user+assistant pairs count as messages). */
export const PROMPT_HISTORY_LIMIT = 10;

/** Soft in-memory ask limit per user. */
export const AI_ASK_RATE_LIMIT = 30;
export const AI_ASK_RATE_WINDOW_MS = 15 * 60_000;
