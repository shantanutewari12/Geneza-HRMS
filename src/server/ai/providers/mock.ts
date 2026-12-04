import { createHash } from "node:crypto";
import { EMBEDDING_DIMENSIONS } from "@/features/ai-assistant/constants";
import type { ChatMessage, EmbeddingProvider, LlmProvider } from "./types";

/** Deterministic hash → unit-ish vector for tests and token-less local indexing. */
export function mockEmbedText(text: string, dimensions = EMBEDDING_DIMENSIONS): number[] {
    const vector = new Array<number>(dimensions).fill(0);
    const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
    if (!normalized) return vector;

    const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
    for (const token of tokens) {
        const digest = createHash("sha256").update(token).digest();
        for (let i = 0; i < dimensions; i += 1) {
            const byte = digest[i % digest.length] ?? 0;
            vector[i]! += (byte / 255) * 2 - 1;
        }
    }

    let norm = 0;
    for (const value of vector) norm += value * value;
    norm = Math.sqrt(norm) || 1;
    return vector.map((value) => value / norm);
}

export function createMockEmbeddingProvider(): EmbeddingProvider {
    return {
        name: "mock",
        async embed(texts: string[]) {
            return texts.map((text) => mockEmbedText(text));
        },
    };
}

/**
 * Stub LLM: answers only from provided context blocks, never invents policy.
 * Prefixes a clear stub notice so users know HF is not configured.
 */
export function createMockLlmProvider(): LlmProvider {
    return {
        name: "mock",
        async complete(messages: ChatMessage[]) {
            const system = messages.find((message) => message.role === "system")?.content ?? "";
            const user = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
            const contextMatch = system.match(/<context>([\s\S]*?)<\/context>/i);
            const context = contextMatch?.[1]?.trim() ?? "";

            if (!context || /no policy context/i.test(context) || context === "(none)") {
                return [
                    "[Stub AI — no Hugging Face token configured]",
                    "I do not have enough indexed HR policy context to answer that.",
                    "Please ask HR to upload the relevant policy, or rephrase using topics covered in indexed documents.",
                ].join("\n");
            }

            const question = user.replace(/^Question:\s*/i, "").trim() || user;
            const snippets = context
                .split(/\n---\n/)
                .map((block) => block.trim())
                .filter(Boolean)
                .slice(0, 3);

            const excerpt = snippets
                .map((block) => {
                    const cite = block.match(/\[Source:\s*([^\]]+)\]/i)?.[1]?.trim();
                    const body = block.replace(/\[Source:[^\]]+\]\s*/i, "").trim().slice(0, 280);
                    return cite ? `(${cite}) ${body}` : body;
                })
                .join(" ");

            return [
                "[Stub AI — grounded from retrieved policy chunks only; configure HF_API_TOKEN for live answers]",
                `Based on the indexed policies provided, here is what I found regarding “${question.slice(0, 120)}”:`,
                excerpt || "The retrieved chunks did not contain a clear answer.",
                "If this does not cover your question, I do not know — I will not invent company policy.",
            ].join("\n\n");
        },
    };
}
