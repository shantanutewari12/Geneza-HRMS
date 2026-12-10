import "server-only";
import { AppError } from "@/lib/errors";
import { HF_PROVIDER_FAILED_MESSAGE } from "@/server/ai/providers/unavailable";
import type { ChatMessage, EmbeddingProvider, LlmProvider } from "./types";

const HF_INFERENCE = "https://router.huggingface.co/hf-inference";
const HF_CHAT = "https://router.huggingface.co/v1/chat/completions";

type HfConfig = {
    token: string;
    embeddingModel: string;
    llmModel: string;
};

async function readErrorDetail(response: Response): Promise<string> {
    const detail = await response.text().catch(() => "");
    return detail.replace(/\s+/g, " ").trim().slice(0, 240);
}

async function hfJson(url: string, token: string, body: unknown): Promise<unknown> {
    let response: Response;
    try {
        response = await fetch(url, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify(body),
        });
    } catch {
        throw new AppError("INTERNAL", HF_PROVIDER_FAILED_MESSAGE);
    }

    if (!response.ok) {
        const detail = await readErrorDetail(response);
        const hint =
            response.status === 401 || response.status === 403
                ? " Invalid or unauthorized HF_API_TOKEN."
                : response.status === 404
                  ? " Check LLM_MODEL / EMBEDDING_MODEL."
                  : response.status === 402
                    ? " Hugging Face Inference Providers require prepaid credits or PRO."
                    : "";
        throw new AppError(
            "INTERNAL",
            `${HF_PROVIDER_FAILED_MESSAGE}${hint}${detail ? ` (${response.status}: ${detail})` : ` (${response.status})`}`,
        );
    }

    try {
        return await response.json();
    } catch {
        throw new AppError("INTERNAL", HF_PROVIDER_FAILED_MESSAGE);
    }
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
            for (const text of texts) {
                const payload = await hfJson(`${HF_INFERENCE}/models/${config.embeddingModel}`, config.token, {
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
    throw new AppError("INTERNAL", HF_PROVIDER_FAILED_MESSAGE);
}

export function createHuggingfaceLlmProvider(config: HfConfig): LlmProvider {
    return {
        name: "huggingface",
        async complete(messages: ChatMessage[]) {
            // OpenAI-compatible chat on the HF router (preferred).
            try {
                const chatPayload = await hfJson(HF_CHAT, config.token, {
                    model: config.llmModel,
                    messages,
                    max_tokens: 800,
                    temperature: 0.2,
                });
                const text = extractGeneratedText(chatPayload);
                if (text) return text;
            } catch (error) {
                if (!(error instanceof AppError)) throw error;
                // Billing/auth failures will not succeed on the classic endpoint either.
                const message = error.message.toLowerCase();
                if (
                    message.includes("(402") ||
                    message.includes("prepaid credits") ||
                    message.includes("pre-paid credits") ||
                    message.includes("(401") ||
                    message.includes("(403")
                ) {
                    throw error;
                }
                // Fall through to classic text-generation for models that are not chat-routed.
            }

            const prompt = messages.map((message) => `${message.role.toUpperCase()}:\n${message.content}`).join("\n\n");
            const payload = await hfJson(`${HF_INFERENCE}/models/${config.llmModel}`, config.token, {
                inputs: prompt,
                parameters: { max_new_tokens: 800, temperature: 0.2, return_full_text: false },
                options: { wait_for_model: true },
            });
            const text = extractGeneratedText(payload);
            if (!text) throw new AppError("INTERNAL", HF_PROVIDER_FAILED_MESSAGE);
            return text;
        },
    };
}
