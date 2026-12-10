import type { ChatMessage, LlmProvider } from "./types";

const STOP_WORDS = new Set([
    "a",
    "an",
    "the",
    "and",
    "or",
    "to",
    "of",
    "in",
    "on",
    "for",
    "is",
    "are",
    "am",
    "i",
    "me",
    "my",
    "do",
    "does",
    "did",
    "how",
    "what",
    "when",
    "where",
    "why",
    "who",
    "which",
    "can",
    "could",
    "would",
    "should",
    "get",
    "got",
    "have",
    "has",
    "with",
    "from",
    "about",
    "please",
    "pls",
    "tell",
    "give",
    "need",
    "want",
    "know",
]);

type PolicySnippet = {
    source: string;
    body: string;
};

function tokenize(text: string): string[] {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function splitSentences(body: string): string[] {
    return body
        .replace(/\r/g, "")
        .split(/\n+/)
        .flatMap((line) => line.split(/(?<=[.!?])\s+/))
        .map((part) => part.trim())
        .filter((part) => part.length > 12)
        .filter((part) => !/^(LEAVE POLICY|HOLIDAY POLICY|CASUAL LEAVE|SICK LEAVE|CARRY FORWARD|PUBLIC HOLIDAYS|FLOATING HOLIDAYS|WORKING ON A HOLIDAY)$/i.test(part));
}

function scoreSentence(sentence: string, questionTokens: string[]): number {
    const sentenceTokens = new Set(tokenize(sentence));
    if (sentenceTokens.size === 0) return 0;
    let score = 0;
    for (const token of questionTokens) {
        if (sentenceTokens.has(token)) score += 2;
        else if ([...sentenceTokens].some((word) => word.includes(token) || token.includes(word))) score += 1;
    }
    if (/\d/.test(sentence)) score += 1;
    return score;
}

function parseSnippets(context: string): PolicySnippet[] {
    return context
        .split(/\n---\n/)
        .map((block) => block.trim())
        .filter(Boolean)
        .map((block) => {
            const cite = block.match(/\[Source[^\]]*:\s*([^\]]+)\]/i)?.[1]?.trim();
            const body = block.replace(/\[Source[^\]]*:[^\]]+\]\s*/i, "").trim();
            const source = (cite ?? "HR policy").replace(/\s*·\s*chunk\s+\d+/i, "").trim();
            return { source, body };
        });
}

function pickEmoji(question: string, answer: string): string {
    const text = `${question} ${answer}`.toLowerCase();
    if (/sick|medical|certificate/.test(text)) return "🤒";
    if (/holiday|floating|compensatory|calendar/.test(text)) return "🎉";
    if (/leave|casual|half-day|carry/.test(text)) return "🗓️";
    return "✨";
}

function humanizeSentence(sentence: string): string {
    let text = sentence.replace(/\s+/g, " ").trim();
    text = text.replace(/^employees are entitled to\s+/i, "You get ");
    text = text.replace(/^each employee may take\s+/i, "You can take ");
    text = text.replace(/^employees are not required to\s+/i, "You usually don’t have to ");
    text = text.replace(/^if an employee is required to\s+/i, "If you’re asked to ");
    text = text.replace(/\bemployees\b/gi, "you");
    text = text.replace(/\ban employee\b/gi, "you");
    if (!/[.!?]$/.test(text)) text = `${text}.`;
    return text;
}

function buildFriendlyAnswer(question: string, snippets: PolicySnippet[]): string {
    const questionTokens = tokenize(question);
    const ranked = snippets
        .flatMap((snippet) =>
            splitSentences(snippet.body).map((sentence) => ({
                sentence,
                source: snippet.source,
                score: scoreSentence(sentence, questionTokens),
            })),
        )
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score);

    const top = ranked.slice(0, 2);
    if (top.length === 0) {
        const fallback = snippets[0];
        const first = fallback ? splitSentences(fallback.body)[0] : null;
        if (!first) {
            return [
                "🤔 I couldn’t find a clear answer in the indexed HR policies for that.",
                "Please check with HR, or ask about leave / holiday rules that are already uploaded.",
            ].join("\n\n");
        }
        const line = humanizeSentence(first);
        return [
            `${pickEmoji(question, line)} ${line}`,
            "",
            `📚 From: ${fallback!.source.split(" · ")[0]}`,
            "",
            "If you need something more specific, just ask another way — or ping HR 😊",
        ].join("\n");
    }

    const lines = top.map((row) => humanizeSentence(row.sentence));
    const uniqueSources = [...new Set(top.map((row) => row.source.split(" · ")[0]!.trim()))];
    const emoji = pickEmoji(question, lines.join(" "));

    return [
        `${emoji} ${lines[0]}`,
        ...(lines[1] ? ["", `Also: ${lines[1]}`] : []),
        "",
        `📚 From: ${uniqueSources.join(" · ")}`,
        "",
        "Hope that helps! Ask if you want another policy detail 😊",
    ].join("\n");
}

/**
 * Builds a short, friendly answer from `<context>` blocks — no generative model.
 */
export function createExtractiveLlmProvider(options?: { notice?: string }): LlmProvider {
    const notice = options?.notice?.trim();

    return {
        name: "extractive",
        async complete(messages: ChatMessage[]) {
            const system = messages.find((message) => message.role === "system")?.content ?? "";
            const user = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
            const contextMatch = system.match(/<context>([\s\S]*?)<\/context>/i);
            const context = contextMatch?.[1]?.trim() ?? "";

            if (!context || /no policy context/i.test(context) || context === "(none)") {
                return [
                    "🤔 I don’t have indexed HR policy notes for that yet.",
                    "",
                    "Try a leave/holiday policy question, or open the sidebar for personal stuff:",
                    "💸 Payslips → Payroll → My payslips",
                    "🌴 Leave → My leave",
                    "🕒 Attendance → My attendance",
                ].join("\n");
            }

            const question = user.replace(/^Question:\s*/i, "").trim() || user;
            const answer = buildFriendlyAnswer(question, parseSnippets(context));
            return notice ? `${notice}\n\n${answer}` : answer;
        },
    };
}
