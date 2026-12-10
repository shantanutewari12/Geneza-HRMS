import "server-only";
import type { askAiSchema, listConversationsSchema } from "@/features/ai-assistant/schemas";
import { AI_ASK_RATE_LIMIT, AI_ASK_RATE_WINDOW_MS } from "@/features/ai-assistant/constants";
import { AppError, ForbiddenError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import { createRateLimiter } from "@/lib/rate-limit";
import type { Actor } from "@/server/access-control/actor";
import { buildUnknownTopicGuide, matchAppGuide } from "@/server/ai/app-guide";
import { buildAiChitchatReply, isAiChitchatMessage } from "@/server/ai/chitchat";
import { assembleAiPrompt, citationsFromChunks } from "@/server/ai/prompt";
import { getAiProviders } from "@/server/ai/providers";
import { createExtractiveLlmProvider } from "@/server/ai/providers/extractive";
import {
    HF_BILLING_NOTICE,
    HF_PROVIDER_FAILED_MESSAGE,
    HF_TOKEN_MISSING_MESSAGE,
    isLlmBillingError,
} from "@/server/ai/providers/unavailable";
import { retrievePolicyChunks } from "@/server/ai/retrieve";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import {
    findAiConversationById,
    insertAiConversation,
    insertAiMessage,
    listAiConversationsForUser,
    listAiMessages,
    touchAiConversation,
} from "@/server/database/data-store/ai-rag";
import type { z } from "zod";

type AskInput = z.output<typeof askAiSchema>;
type ListConversationsInput = z.output<typeof listConversationsSchema>;

const askLimiter = createRateLimiter({ limit: AI_ASK_RATE_LIMIT, windowMs: AI_ASK_RATE_WINDOW_MS });

function canAsk(actor: Actor) {
    return actor.permissions.has("ai:ask");
}

function toConversationView(row: NonNullable<Awaited<ReturnType<typeof findAiConversationById>>>) {
    return {
        id: row.id,
        userId: row.userId,
        title: row.title,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}

function toMessageView(row: Awaited<ReturnType<typeof listAiMessages>>[number]) {
    return {
        id: row.id,
        conversationId: row.conversationId,
        role: row.role,
        content: row.content,
        citations: row.citations ?? null,
        createdAt: row.createdAt.toISOString(),
    };
}

export async function listAiConversations({ actor, filter }: { actor: Actor; filter: ListConversationsInput }) {
    if (!canAsk(actor)) throw new ForbiddenError("You cannot use the AI assistant.");
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listAiConversationsForUser(actor.userId, { offset, limit: pageSize });
    return {
        items: items.map(toConversationView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function getAiConversationThread({ actor, conversationId }: { actor: Actor; conversationId: string }) {
    if (!canAsk(actor)) throw new ForbiddenError("You cannot use the AI assistant.");
    const conversation = await findAiConversationById(conversationId);
    if (!conversation || conversation.userId !== actor.userId) {
        throw new NotFoundError("Conversation not found.");
    }
    const messages = await listAiMessages(conversationId);
    return {
        conversation: toConversationView(conversation),
        messages: messages.map(toMessageView),
    };
}

async function generateGroundedAnswer({
    question,
    chunks,
    history,
}: {
    question: string;
    chunks: Awaited<ReturnType<typeof retrievePolicyChunks>>;
    history: Array<{ role: "user" | "assistant" | "system"; content: string }>;
}): Promise<string> {
    const providers = getAiProviders();

    if (!providers.llmAvailable) {
        return HF_TOKEN_MISSING_MESSAGE;
    }

    if (chunks.length === 0) {
        return matchAppGuide(question) ?? buildUnknownTopicGuide(question);
    }

    const prompt = assembleAiPrompt({ question, chunks, history });
    try {
        return await providers.llm.complete(prompt);
    } catch (error) {
        // HF Inference Providers often return 402 without prepaid credits — fall back to extractive grounding.
        if (isLlmBillingError(error)) {
            return createExtractiveLlmProvider({ notice: HF_BILLING_NOTICE }).complete(prompt);
        }
        if (error instanceof AppError) {
            return error.message || HF_PROVIDER_FAILED_MESSAGE;
        }
        return HF_PROVIDER_FAILED_MESSAGE;
    }
}

export async function askAiAssistant({ actor, input }: { actor: Actor; input: AskInput }) {
    if (!canAsk(actor)) throw new ForbiddenError("You cannot use the AI assistant.");

    const limit = askLimiter.check(actor.userId);
    if (!limit.allowed) {
        throw new RateLimitedError("Too many AI questions. Please wait a few minutes and try again.");
    }

    let conversation = input.conversationId ? await findAiConversationById(input.conversationId) : null;
    if (input.conversationId) {
        if (!conversation || conversation.userId !== actor.userId) {
            throw new NotFoundError("Conversation not found.");
        }
    } else {
        const title = input.question.trim().slice(0, 80);
        conversation = await insertAiConversation({
            userId: actor.userId,
            title: title || "New chat",
        });
    }

    const prior = await listAiMessages(conversation.id);
    const userMessage = await insertAiMessage({
        conversationId: conversation.id,
        role: "user",
        content: input.question.trim(),
    });

    const providers = getAiProviders();
    const question = input.question.trim();
    let answer: string;
    let citations: ReturnType<typeof citationsFromChunks> = [];

    if (isAiChitchatMessage(question)) {
        answer = buildAiChitchatReply(question);
    } else {
        const appGuide = matchAppGuide(question);
        if (appGuide) {
            // Personal/app “where do I find X?” — never invent private data; show click-steps instead.
            answer = appGuide;
        } else {
            const chunks = await retrievePolicyChunks({ question });
            answer = await generateGroundedAnswer({
                question,
                chunks,
                history: prior.map((message) => ({ role: message.role, content: message.content })),
            });
            // Citations only when live LLM path ran with retrieved context (not chitchat / missing token).
            if (chunks.length > 0 && providers.llmAvailable) {
                citations = citationsFromChunks(chunks);
            }
        }
    }

    const assistantMessage = await insertAiMessage({
        conversationId: conversation.id,
        role: "assistant",
        content: answer,
        citations,
    });
    await touchAiConversation(conversation.id);

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "AI_ASSISTANT_ASKED",
        entityType: "ai_conversation",
        entityId: conversation.id,
        after: {
            questionPreview: question.slice(0, 120),
            citationCount: citations.length,
            mock: providers.isMock,
            llmAvailable: providers.llmAvailable,
            chitchat: isAiChitchatMessage(question),
        },
    });

    return {
        conversation: toConversationView((await findAiConversationById(conversation.id))!),
        userMessage: toMessageView(userMessage),
        assistantMessage: toMessageView(assistantMessage),
        citations,
        isMock: providers.isMock,
        llmAvailable: providers.llmAvailable,
    };
}
