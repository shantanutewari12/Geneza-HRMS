const CHITCHAT_EXACT = new Set([
    "hey",
    "heyy",
    "heyyy",
    "hiee",
    "hii",
    "hiii",
    "hi",
    "hello",
    "helloo",
    "hiya",
    "yo",
    "sup",
    "thanks",
    "thank you",
    "thankyou",
    "thx",
    "ty",
    "ok",
    "okay",
    "cool",
    "great",
    "bye",
    "goodbye",
    "good bye",
    "see you",
    "good morning",
    "good afternoon",
    "good evening",
    "good night",
    "howdy",
]);

const CHITCHAT_PATTERNS = [
    /^(he+y+|hi+|hie+e*|hello+|hiya|yo)([!.\s]*)$/i,
    /^(hey|hi|hello|hiee)\s+(there|geneza|team|all)([!.\s]*)$/i,
    /^(thanks|thank you|thx|ty)([!.\s]*)$/i,
    /^(thanks|thank you)(\s+(so much|a lot))?([!.\s]*)$/i,
    /^(good\s+(morning|afternoon|evening|night))([!.\s]*)$/i,
    /^(bye|goodbye|good\s+bye|see\s+ya|see\s+you)([!.\s]*)$/i,
    /^(ok|okay|cool|great|got it|perfect)([!.\s]*)$/i,
    /^how are you([!.\s?]*)$/i,
];

/**
 * True for short conversational turns that should not trigger policy retrieval.
 * Policy questions (even short ones like "leave days?") return false.
 */
export function isAiChitchatMessage(raw: string): boolean {
    const text = raw.trim().replace(/\s+/g, " ");
    if (!text || text.length > 80) return false;
    if (/[?]/.test(text)) return false;
    if (/\b(leave|holiday|policy|attendance|payroll|wfh|remote|notice|reimburs)/i.test(text)) {
        return false;
    }

    const normalized = text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, "")
        .replace(/\s+/g, " ")
        .trim();
    if (!normalized) return false;
    if (CHITCHAT_EXACT.has(normalized)) return true;
    return CHITCHAT_PATTERNS.some((pattern) => pattern.test(text));
}

export function buildAiChitchatReply(raw: string): string {
    const text = raw.trim().toLowerCase();
    if (/thank|thx|\bty\b/.test(text)) {
        return "You're welcome! 😊 Ask me anytime about leave, holidays, or other indexed HR policies.";
    }
    if (/bye|goodbye|see you|good night/.test(text)) {
        return "Bye for now! 👋 I’m here whenever you need a quick policy check.";
    }
    if (/how are you/.test(text)) {
        return "Doing great, thanks! ✨ What HR policy can I help with?";
    }
    return "Hey! 👋 I’m Geneza AI — ask me about leave, holidays, or other indexed HR policies and I’ll keep it simple.";
}
