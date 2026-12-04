import "server-only";
import { AppError } from "@/lib/errors";
import type { ChatMessage, EmbeddingProvider, LlmProvider } from "./types";

const HF_ROUTER = "https://router.huggingface.co/hf-inference";

type HfConfig = {
    token: string;
    embeddingModel: string;
    llmModel: string;
};

async function hfPost(path: string, token: string, body: unknown): Promise<unknown> {
    const response = await fetch(`${HF_ROUTER}${path}`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new AppError(
            "INTERNAL",
            `Hugging Face request failed (${response.status}). ${detail.slice(0, 200)}`.trim(),
        );
    }
    return response.json();
}

function flattenEmbedding(payload: unknown): number[] {
    if (Array.isArray(payload)) {
        if (payload.length > 0 && typeof payload[0] === "number") return payload as number[];
        if (payload.length > 0 && Array.isArray(payload[0])) return flattenEmbedding(payload[0]);
    }
    if (payload && typeof payload === "object" && "embeddings" in payload) {
        return flattenEmbedding((payload as { embeddings: unknown }).embeddings);
    }
    throw new AppError("INTERNAL", "Unexpected embedding response from Hugging Face.");
}

export function createHuggingfaceEmbeddingProvider(config: HfConfig): EmbeddingProvider {
    return {
        name: "huggingface",
        async embed(texts: string[]) {
            const results: number[][] = [];
            // Feature-extraction endpoint accepts one input at a time for most models.
            for (const text of texts) {
                const payload = await hfPost(`/models/${config.embeddingModel}`, config.token, {
                    inputs: text,
                    options: { wait_for_model: true },
                });
                results.push(flattenEmbedding(payload));
            }
            return results;
        },
    };
}

function extractGeneratedText(payload: unknown): string {
    if (typeof payload === "string") return payload.trim();
    if (Array.isArray(payload) && payload[0] && typeof payload[0] === "object") {
        const first = payload[0] as Record<string, unknown>;
        if (typeof first.generated_text === "string") return first.generated_text.trim();
    }
    if (payload && typeof payload === "object") {
        const record = payload as Record<string, unknown>;
        if (typeof record.generated_text === "string") return record.generated_text.trim();
        if (Array.isArray(record.choices) && record.choices[0]) {
            const choice = record.choices[0] as { message?: { content?: string }; text?: string };
            if (choice.message?.content) return choice.message.content.trim();
            if (choice.text) return choice.text.trim();
        }
    }
    throw new AppError("INTERNAL", "Unexpected chat response from Hugging Face.");
}

export function createHuggingfaceLlmProvider(config: HfConfig): LlmProvider {
    return {
        name: "huggingface",
        async complete(messages: ChatMessage[]) {
            // Prefer OpenAI-compatible chat when the model supports it; fall back to text-generation.
            try {
                const chatPayload = await hfPost(`/models/${config.llmModel}/v1/chat/completions`, config.token, {
                    model: config.llmModel,
                    messages,
                    max_tokens: 800,
                    temperature: 0.2,
                });
                return extractGeneratedText(chatPayload);
            } catch {
                const prompt = messages
                    .map((message) => `${message.role.toUpperCase()}:\n${message.content}`)
                    .join("\n\n");
                const payload = await hfPost(`/models/${config.llmModel}`, config.token, {
                    inputs: prompt,
                    parameters: { max_new_tokens: 800, temperature: 0.2, return_full_text: false },
                    options: { wait_for_model: true },
                });
                return extractGeneratedText(payload);
            }
        },
    };
}
