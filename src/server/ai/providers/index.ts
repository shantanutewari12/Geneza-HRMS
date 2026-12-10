import "server-only";
import { createExtractiveLlmProvider } from "./extractive";
import { createGroqLlmProvider, DEFAULT_GROQ_MODEL } from "./groq";
import { createHuggingfaceEmbeddingProvider, createHuggingfaceLlmProvider } from "./huggingface";
import { createMockEmbeddingProvider, createMockLlmProvider } from "./mock";
import type { AiProviders, LlmProvider } from "./types";
import { createUnavailableLlmProvider, HF_BILLING_NOTICE, isLlmBillingError } from "./unavailable";

const DEFAULT_HF_LLM_MODEL = "HuggingFaceH4/zephyr-7b-beta";

function readHfToken(): string | undefined {
    // Prefer process.env so Next.js .env.local works and Vitest can import this module
    // without requiring full serverEnv validation at load time.
    const candidates = [process.env.HF_API_TOKEN, process.env.HUGGINGFACE_HUB_TOKEN, process.env.HF_TOKEN];
    for (const value of candidates) {
        const token = value?.trim();
        if (token) return token;
    }
    return undefined;
}

function readGroqToken(): string | undefined {
    const token = process.env.GROQ_API_KEY?.trim();
    return token || undefined;
}

function readEmbeddingModel(): string {
    return process.env.EMBEDDING_MODEL?.trim() || "sentence-transformers/all-MiniLM-L6-v2";
}

function readLlmModel(provider: string): string {
    const configured = process.env.LLM_MODEL?.trim();
    if (configured) return configured;
    return provider === "groq" ? DEFAULT_GROQ_MODEL : DEFAULT_HF_LLM_MODEL;
}

function readProviderName(): "huggingface" | "groq" | "extractive" {
    const value = (process.env.LLM_PROVIDER ?? "huggingface").trim().toLowerCase();
    if (value === "groq" || value === "extractive" || value === "huggingface") return value;
    return "huggingface";
}

function withExtractiveBillingFallback(primary: LlmProvider): LlmProvider {
    const extractive = createExtractiveLlmProvider({ notice: HF_BILLING_NOTICE });
    return {
        name: `${primary.name}+extractive-fallback`,
        async complete(messages) {
            try {
                return await primary.complete(messages);
            } catch (error) {
                if (isLlmBillingError(error)) {
                    return extractive.complete(messages);
                }
                throw error;
            }
        },
    };
}

/**
 * Factory for embeddings + LLM.
 * - huggingface (+ HF token): HF chat, with extractive fallback on 402 billing errors
 * - groq (+ GROQ_API_KEY): free-tier generative chat (embeddings still mock/HF)
 * - extractive: answer only from retrieved policy text (no cloud LLM)
 * - no keys: mock embeddings + unavailable LLM (clear config message)
 */
export function createAiProviders(): AiProviders {
    const provider = readProviderName();
    const hfToken = readHfToken();
    const groqToken = readGroqToken();

    if (process.env.NODE_ENV === "test" && !hfToken && !groqToken && provider !== "extractive") {
        return {
            embedding: createMockEmbeddingProvider(),
            llm: createMockLlmProvider(),
            isMock: true,
            llmAvailable: true,
        };
    }

    // HF Inference embeddings also bill (402). Free paths use deterministic mock vectors.
    const useHfEmbeddings = Boolean(hfToken) && provider === "huggingface";
    const embedding = useHfEmbeddings
        ? createHuggingfaceEmbeddingProvider({
              token: hfToken!,
              embeddingModel: readEmbeddingModel(),
              llmModel: readLlmModel("huggingface"),
          })
        : createMockEmbeddingProvider();

    if (provider === "extractive") {
        return {
            embedding,
            llm: createExtractiveLlmProvider(),
            isMock: !useHfEmbeddings,
            llmAvailable: true,
        };
    }

    if (provider === "groq") {
        if (!groqToken) {
            return {
                embedding,
                llm: createUnavailableLlmProvider(),
                isMock: !useHfEmbeddings,
                llmAvailable: false,
            };
        }
        return {
            embedding,
            llm: createGroqLlmProvider({ token: groqToken, model: readLlmModel("groq") }),
            isMock: !useHfEmbeddings,
            llmAvailable: true,
        };
    }

    // Default: huggingface
    if (!hfToken) {
        // Prefer Groq automatically when only GROQ_API_KEY is present.
        if (groqToken) {
            return {
                embedding,
                llm: createGroqLlmProvider({ token: groqToken, model: readLlmModel("groq") }),
                isMock: true,
                llmAvailable: true,
            };
        }
        return {
            embedding,
            llm: createUnavailableLlmProvider(),
            isMock: true,
            llmAvailable: false,
        };
    }

    return {
        embedding,
        llm: withExtractiveBillingFallback(
            createHuggingfaceLlmProvider({
                token: hfToken,
                embeddingModel: readEmbeddingModel(),
                llmModel: readLlmModel("huggingface"),
            }),
        ),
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
