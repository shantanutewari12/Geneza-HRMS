import "server-only";
import { serverEnv } from "@/data/env/server";
import { createHuggingfaceEmbeddingProvider, createHuggingfaceLlmProvider } from "./huggingface";
import { createMockEmbeddingProvider, createMockLlmProvider } from "./mock";
import type { AiProviders } from "./types";
import { createUnavailableLlmProvider } from "./unavailable";

const DEFAULT_LLM_MODEL = "HuggingFaceH4/zephyr-7b-beta";

/** Accepts HF_API_TOKEN plus common Hugging Face CLI aliases. */
function readToken(): string | undefined {
    const candidates = [
        serverEnv.HF_API_TOKEN,
        process.env.HF_API_TOKEN,
        process.env.HUGGINGFACE_HUB_TOKEN,
        process.env.HF_TOKEN,
    ];
    for (const value of candidates) {
        const token = value?.trim();
        if (token) return token;
    }
    return undefined;
}

function readEmbeddingModel(): string {
    return serverEnv.EMBEDDING_MODEL?.trim() || process.env.EMBEDDING_MODEL?.trim() || "sentence-transformers/all-MiniLM-L6-v2";
}

function readLlmModel(): string {
    return serverEnv.LLM_MODEL?.trim() || process.env.LLM_MODEL?.trim() || DEFAULT_LLM_MODEL;
}

/**
 * Factory for embeddings + LLM.
 * - With HF_API_TOKEN: live Hugging Face embeddings and chat.
 * - Without token: deterministic mock embeddings (indexing still works) + unavailable LLM
 *   so ask cannot silently return stub “grounded” answers.
 * - NODE_ENV=test default still uses mock LLM for unit tests that do not inject providers;
 *   ask tests that need live/unavailable behaviour call `setAiProvidersForTests`.
 */
export function createAiProviders(): AiProviders {
    const token = readToken();

    if (process.env.NODE_ENV === "test" && !token) {
        return {
            embedding: createMockEmbeddingProvider(),
            llm: createMockLlmProvider(),
            isMock: true,
            llmAvailable: true,
        };
    }

    if (!token) {
        return {
            embedding: createMockEmbeddingProvider(),
            llm: createUnavailableLlmProvider(),
            isMock: true,
            llmAvailable: false,
        };
    }

    const config = {
        token,
        embeddingModel: readEmbeddingModel(),
        llmModel: readLlmModel(),
    };

    return {
        embedding: createHuggingfaceEmbeddingProvider(config),
        llm: createHuggingfaceLlmProvider(config),
        isMock: false,
        llmAvailable: true,
    };
}

let cached: AiProviders | null = null;

export function getAiProviders(): AiProviders {
    if (!cached) cached = createAiProviders();
    return cached;
}

/** Test helper. Clears the cache when passed null. */
export function setAiProvidersForTests(providers: AiProviders | null) {
    cached = providers;
}

export type { AiProviders, ChatMessage, EmbeddingProvider, LlmProvider } from "./types";
