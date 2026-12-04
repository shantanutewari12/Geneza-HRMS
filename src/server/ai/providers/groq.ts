import "server-only";
import { AppError } from "@/lib/errors";
import { HF_PROVIDER_FAILED_MESSAGE } from "@/server/ai/providers/unavailable";
import type { ChatMessage, LlmProvider } from "./types";

const GROQ_CHAT = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_GROQ_MODEL = "llama-3.1-8b-instant";

type GroqConfig = {
    token: string;
    model: string;
};

function extractText(payload: unknown): string {
    if (payload && typeof payload === "object") {
        const record = payload as { choices?: Array<{ message?: { content?: string } }> };
        const content = record.choices?.[0]?.message?.content?.trim();
        if (content) return content;
    }
    throw new AppError("INTERNAL", HF_PROVIDER_FAILED_MESSAGE);
}

/** Free-tier friendly OpenAI-compatible chat (https://console.groq.com). */
export function createGroqLlmProvider(config: GroqConfig): LlmProvider {
    return {
        name: "groq",
        async complete(messages: ChatMessage[]) {
            let response: Response;
            try {
                response = await fetch(GROQ_CHAT, {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${config.token}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        model: config.model || DEFAULT_GROQ_MODEL,
                        messages,
                        temperature: 0.2,
                        max_tokens: 800,
                    }),
                });
            } catch {
                throw new AppError("INTERNAL", HF_PROVIDER_FAILED_MESSAGE);
            }

            if (!response.ok) {
                const detail = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 200);
                throw new AppError(
                    "INTERNAL",
                    `Groq request failed (${response.status})${detail ? `: ${detail}` : ""}. Check GROQ_API_KEY and LLM_MODEL.`,
                );
            }

            return extractText(await response.json());
        },
    };
}

export { DEFAULT_GROQ_MODEL };
