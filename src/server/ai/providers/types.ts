export type EmbeddingProvider = {
    readonly name: string;
    embed(texts: string[]): Promise<number[][]>;
};

export type ChatMessage = {
    role: "system" | "user" | "assistant";
    content: string;
};

export type LlmProvider = {
    readonly name: string;
    complete(messages: ChatMessage[]): Promise<string>;
};

export type AiProviders = {
    embedding: EmbeddingProvider;
    llm: LlmProvider;
    /** True when answers are stubbed (no HF token / test). */
    isMock: boolean;
};
