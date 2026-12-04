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
    /**
     * True when embeddings are the local deterministic mock (no HF token / tests).
     * Indexing still works; live chat requires `llmAvailable`.
     */
    isMock: boolean;
    /** False when HF_API_TOKEN is missing — ask must not invent stub grounded answers. */
    llmAvailable: boolean;
};
