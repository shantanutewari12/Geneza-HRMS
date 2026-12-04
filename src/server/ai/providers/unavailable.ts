import { AppError } from "@/lib/errors";
import type { LlmProvider } from "./types";

export const HF_TOKEN_MISSING_MESSAGE =
    "AI live answers are not configured. Set HF_API_TOKEN or GROQ_API_KEY (see .env.example), then restart the app. You can also set LLM_PROVIDER=extractive to answer from indexed policy text without a cloud model.";

export const HF_PROVIDER_FAILED_MESSAGE =
    "The AI provider failed to generate an answer. Check your API key, LLM_MODEL, and provider availability, then try again.";

export const HF_BILLING_NOTICE =
    "Note: Hugging Face Inference Providers returned a billing/credits error (402). Showing an extractive answer from indexed policy text only. Add HF prepaid credits/PRO, or set LLM_PROVIDER=groq with GROQ_API_KEY for free generative answers.";

export function isLlmBillingError(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    const text = error.message.toLowerCase();
    return (
        text.includes("(402") ||
        text.includes("pre-paid credits") ||
        text.includes("prepaid credits") ||
        text.includes("purchase pre-paid") ||
        text.includes("subscribe to pro") ||
        text.includes("payment required")
    );
}

/** Used when HF_API_TOKEN is missing so chat cannot silently return fake grounded text. */
export function createUnavailableLlmProvider(): LlmProvider {
    return {
        name: "unavailable",
        async complete() {
            throw new AppError("VALIDATION", HF_TOKEN_MISSING_MESSAGE);
        },
    };
}
