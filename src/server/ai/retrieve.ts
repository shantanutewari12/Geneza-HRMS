import "server-only";
import { RETRIEVE_MIN_SCORE, RETRIEVE_TOP_K } from "@/features/ai-assistant/constants";
import { cosineSimilarity } from "@/server/ai/cosine";
import { embedTexts } from "@/server/ai/embed";
import { listIndexedPolicyChunks } from "@/server/database/data-store/ai-rag";
import type { EmbeddingProvider } from "@/server/ai/providers";

export type RetrievedChunk = {
    chunkId: string;
    documentId: string;
    title: string;
    chunkIndex: number;
    content: string;
    heading: string | null;
    score: number;
};

/**
 * Top-k semantic retrieval over INDEXED policy chunks.
 * Uses JS cosine over jsonb embeddings (works on Postgres + PGlite). Chunks below
 * `minScore` are dropped so unrelated policies are not stuffed into the prompt.
 */
export async function retrievePolicyChunks({
    question,
    topK = RETRIEVE_TOP_K,
    minScore = RETRIEVE_MIN_SCORE,
    embeddingProvider,
}: {
    question: string;
    topK?: number;
    minScore?: number;
    embeddingProvider?: EmbeddingProvider;
}): Promise<RetrievedChunk[]> {
    const [queryVector] = await embedTexts([question], embeddingProvider);
    if (!queryVector) return [];

    const candidates = await listIndexedPolicyChunks();
    if (candidates.length === 0) return [];

    const scored = candidates
        .map((chunk) => ({
            chunkId: chunk.id,
            documentId: chunk.documentId,
            title: chunk.documentTitle,
            chunkIndex: chunk.chunkIndex,
            content: chunk.content,
            heading: chunk.heading,
            score: cosineSimilarity(queryVector, chunk.embedding),
        }))
        .sort((a, b) => b.score - a.score);

    const top = scored.slice(0, topK).filter((chunk) => chunk.score >= minScore);
    if (top.length === 0) return [];

    // Keep near-peers of the best hit; drop stragglers that barely cleared the floor.
    const best = top[0]!.score;
    const relativeFloor = Math.max(minScore, best * 0.72);
    return top.filter((chunk) => chunk.score >= relativeFloor);
}
