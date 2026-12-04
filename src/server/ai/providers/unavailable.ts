import { AppError } from "@/lib/errors";
import type { LlmProvider } from "./types";

export const HF_TOKEN_MISSING_MESSAGE =
    "AI live answers are not configured. Set HF_API_TOKEN in the server environment (see .env.example), then restart the app.";

export const HF_PROVIDER_FAILED_MESSAGE =
    "The AI provider failed to generate an answer. Check HF_API_TOKEN, LLM_MODEL, and Hugging Face availability, then try again.";

/** Used when HF_API_TOKEN is missing so chat cannot silently return fake grounded text. */
export function createUnavailableLlmProvider(): LlmProvider {
    return {
        name: "unavailable",
        async complete() {
            throw new AppError("VALIDATION", HF_TOKEN_MISSING_MESSAGE);
        },
    };
}
