import "server-only";
import { createHuggingfaceEmbeddingProvider, createHuggingfaceLlmProvider } from "./huggingface";
import { createMockEmbeddingProvider, createMockLlmProvider } from "./mock";
import type { AiProviders } from "./types";

const DEFAULT_LLM_MODEL = "HuggingFaceH4/zephyr-7b-beta";

function readToken(): string | undefined {
    const token = process.env.HF_API_TOKEN?.trim();
    return token && token.length > 0 ? token : undefined;
}

function readEmbeddingModel(): string {
    return process.env.EMBEDDING_MODEL?.trim() || "sentence-transformers/all-MiniLM-L6-v2";
}

function readLlmModel(): string {
    return process.env.LLM_MODEL?.trim() || DEFAULT_LLM_MODEL;
}

/**
 * Factory: mock when NODE_ENV=test or HF_API_TOKEN is missing; otherwise Hugging Face Inference.
 * Document upload/indexing still works in mock mode (deterministic embeddings + stub answers).
 */
export function createAiProviders(): AiProviders {
    const token = readToken();
    const useMock = process.env.NODE_ENV === "test" || !token;

    if (useMock) {
        return {
            embedding: createMockEmbeddingProvider(),
            llm: createMockLlmProvider(),
            isMock: true,
        };
    }

    const config = {
        token: token!,
        embeddingModel: readEmbeddingModel(),
        llmModel: readLlmModel(),
    };

    return {
        embedding: createHuggingfaceEmbeddingProvider(config),
        llm: createHuggingfaceLlmProvider(config),
        isMock: false,
    };
}

let cached: AiProviders | null = null;

export function getAiProviders(): AiProviders {
    if (!cached) cached = createAiProviders();
    return cached;
}

/** Test helper. */
export function setAiProvidersForTests(providers: AiProviders | null) {
    cached = providers;
}

export type { AiProviders, ChatMessage, EmbeddingProvider, LlmProvider } from "./types";
