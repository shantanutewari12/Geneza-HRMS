import "server-only";
import { EMBEDDING_DIMENSIONS } from "@/features/ai-assistant/constants";
import { getAiProviders, type EmbeddingProvider } from "@/server/ai/providers";
import { AppError } from "@/lib/errors";

const BATCH_SIZE = 16;

function assertDimensions(vector: number[]) {
    if (vector.length !== EMBEDDING_DIMENSIONS) {
        throw new AppError(
            "INTERNAL",
            `Embedding dimension mismatch: expected ${EMBEDDING_DIMENSIONS}, got ${vector.length}.`,
        );
    }
}

/** Batch-embed texts via the configured provider. */
export async function embedTexts(
    texts: string[],
    provider: EmbeddingProvider = getAiProviders().embedding,
): Promise<number[][]> {
    if (texts.length === 0) return [];
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
        const batch = texts.slice(i, i + BATCH_SIZE);
        const vectors = await provider.embed(batch);
        if (vectors.length !== batch.length) {
            throw new AppError("INTERNAL", "Embedding provider returned the wrong batch size.");
        }
        for (const vector of vectors) assertDimensions(vector);
        out.push(...vectors);
    }
    return out;
}
