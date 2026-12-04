import type { ChatMessage, LlmProvider } from "./types";

/**
 * Builds an answer strictly from `<context>` blocks — no generative model.
 * Used when cloud LLM billing blocks Inference Providers (e.g. HF 402).
 */
export function createExtractiveLlmProvider(options?: { notice?: string }): LlmProvider {
    const notice =
        options?.notice ??
        "Answered from indexed policy text only (extractive mode — no generative model was used).";

    return {
        name: "extractive",
        async complete(messages: ChatMessage[]) {
            const system = messages.find((message) => message.role === "system")?.content ?? "";
            const user = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
            const contextMatch = system.match(/<context>([\s\S]*?)<\/context>/i);
            const context = contextMatch?.[1]?.trim() ?? "";

            if (!context || /no policy context/i.test(context) || context === "(none)") {
                return [
                    "I do not have enough indexed HR policy context to answer that question.",
                    "I will not invent company policy. Please ask HR, or ensure the relevant policy document has been uploaded and indexed.",
                ].join("\n\n");
            }

            const question = user.replace(/^Question:\s*/i, "").trim() || user;
            const snippets = context
                .split(/\n---\n/)
                .map((block) => block.trim())
                .filter(Boolean)
                .slice(0, 4);

            const lines = snippets.map((block, index) => {
                const cite = block.match(/\[Source[^\]]*:\s*([^\]]+)\]/i)?.[1]?.trim();
                const body = block
                    .replace(/\[Source[^\]]*:[^\]]+\]\s*/i, "")
                    .trim()
                    .slice(0, 420);
                const label = cite ?? `Source ${index + 1}`;
                return `• [${label}]\n${body}`;
            });

            return [
                notice,
                "",
                `Regarding “${question.slice(0, 160)}”, the indexed policies say:`,
                "",
                ...lines,
                "",
                "If this does not fully answer your question, I do not know — I will not invent company policy. Please ask HR.",
            ].join("\n");
        },
    };
}
