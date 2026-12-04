import "server-only";
import type { askAiSchema, listConversationsSchema } from "@/features/ai-assistant/schemas";
import { AI_ASK_RATE_LIMIT, AI_ASK_RATE_WINDOW_MS } from "@/features/ai-assistant/constants";
import { ForbiddenError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import { createRateLimiter } from "@/lib/rate-limit";
import type { Actor } from "@/server/access-control/actor";
import { assembleAiPrompt, citationsFromChunks } from "@/server/ai/prompt";
import { getAiProviders } from "@/server/ai/providers";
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

export async function listAiConversations({
    actor,
    filter,
}: {
    actor: Actor;
    filter: ListConversationsInput;
}) {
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

export async function getAiConversationThread({
    actor,
    conversationId,
}: {
    actor: Actor;
    conversationId: string;
}) {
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

    const chunks = await retrievePolicyChunks({ question: input.question });
    const providers = getAiProviders();
    const prompt = assembleAiPrompt({
        question: input.question,
        chunks,
        history: prior.map((message) => ({ role: message.role, content: message.content })),
    });

    let answer: string;
    if (chunks.length === 0) {
        answer = [
            providers.isMock ? "[Stub AI — no Hugging Face token configured]" : null,
            "I do not have enough indexed HR policy context to answer that question.",
            "I will not invent company policy. Please ask HR, or ensure the relevant policy document has been uploaded and indexed.",
        ]
            .filter(Boolean)
            .join("\n\n");
    } else {
        answer = await providers.llm.complete(prompt);
    }

    const citations = chunks.length > 0 ? citationsFromChunks(chunks) : [];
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
            questionPreview: input.question.slice(0, 120),
            citationCount: citations.length,
            mock: providers.isMock,
        },
    });

    return {
        conversation: toConversationView((await findAiConversationById(conversation.id))!),
        userMessage: toMessageView(userMessage),
        assistantMessage: toMessageView(assistantMessage),
        citations,
        isMock: providers.isMock,
    };
}
