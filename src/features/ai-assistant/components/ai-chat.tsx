"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BotIcon, MessageSquarePlusIcon, SendIcon } from "lucide-react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { TextField } from "@/components/layout/form-fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AiMessageBubble } from "@/features/ai-assistant/components/ai-message-bubble";
import { useAiConversationThread, useAiConversations, useAskAi } from "@/features/ai-assistant/hooks/use-ai-assistant";
import { useChatScrollToBottom } from "@/features/ai-assistant/hooks/use-chat-scroll-to-bottom";
import { cn } from "@/lib/utils";

const askSchema = z.object({
    question: z.string().trim().min(1).max(2000),
});

type AskValues = z.input<typeof askSchema>;

/** `undefined` = follow newest conversation; `null` = compose a new chat. */
export function AiChat() {
    const [selection, setSelection] = useState<string | null | undefined>(undefined);
    const conversations = useAiConversations({ page: 1, pageSize: 30 });
    const conversationId = selection === undefined ? (conversations.data?.items[0]?.id ?? null) : selection;
    const thread = useAiConversationThread(conversationId);
    const ask = useAskAi();
    const form = useForm<AskValues>({
        resolver: zodResolver(askSchema),
        defaultValues: { question: "" },
    });

    const messages = thread.data?.messages ?? [];
    const emptyChat = !conversationId || messages.length === 0;
    const lastMessageId = messages.at(-1)?.id ?? null;
    const bottomRef = useChatScrollToBottom(
        `${conversationId ?? "new"}:${messages.length}:${lastMessageId}:${ask.isPending}`,
    );

    const subtitle = useMemo(() => {
        if (ask.isPending) return "Thinking…";
        if (emptyChat) return "Ask about leave, holidays, and other indexed HR policies.";
        return "Answers are grounded in indexed policy documents only.";
    }, [ask.isPending, emptyChat]);

    async function onSubmit(values: AskValues) {
        const result = await ask.mutateAsync({
            question: values.question,
            conversationId: conversationId ?? undefined,
        });
        setSelection(result.conversation.id);
        form.reset({ question: "" });
    }

    return (
        <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
            <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
                    <CardTitle className="text-sm">Conversations</CardTitle>
                    <Button
                        size="icon-sm"
                        variant="outline"
                        aria-label="New conversation"
                        onClick={() => setSelection(null)}
                    >
                        <MessageSquarePlusIcon className="size-4" />
                    </Button>
                </CardHeader>
                <CardContent className="px-2 pb-3">
                    <DataWrapper
                        isLoading={conversations.isLoading}
                        isError={conversations.isError}
                        error={conversations.error}
                        isEmpty={!conversations.data?.items.length}
                        emptyTitle="No chats yet"
                        emptyDescription="Ask a policy question to start."
                        onRetry={() => void conversations.refetch()}
                    >
                        <ScrollArea className="h-[420px] pr-2">
                            <ul className="space-y-1">
                                {conversations.data?.items.map((item) => (
                                    <li key={item.id}>
                                        <button
                                            type="button"
                                            className={cn(
                                                "w-full rounded-md px-2 py-2 text-left text-sm hover:bg-muted",
                                                conversationId === item.id && "bg-muted font-medium",
                                            )}
                                            onClick={() => setSelection(item.id)}
                                        >
                                            <span className="line-clamp-2">{item.title ?? "Untitled"}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </ScrollArea>
                    </DataWrapper>
                </CardContent>
            </Card>

            <Card className="flex min-h-[520px] flex-col">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <BotIcon className="size-4" />
                        Geneza AI
                    </CardTitle>
                    <CardDescription>{subtitle}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-4">
                    <div className="flex-1 rounded-md border bg-muted/20 p-3">
                        {conversationId ? (
                            <DataWrapper
                                isLoading={thread.isLoading}
                                isError={thread.isError}
                                error={thread.error}
                                isEmpty={messages.length === 0}
                                emptyTitle="Start the conversation"
                                emptyDescription="Ask about leave entitlements, holidays, or other indexed policies."
                                onRetry={() => void thread.refetch()}
                            >
                                <ScrollArea className="h-[360px] pr-3">
                                    <div className="space-y-3">
                                        {messages.map((message) => (
                                            <AiMessageBubble key={message.id} message={message} />
                                        ))}
                                        {ask.isPending ? (
                                            <p className="px-1 text-xs text-muted-foreground">Thinking…</p>
                                        ) : null}
                                        <div ref={bottomRef} aria-hidden className="h-px w-full" />
                                    </div>
                                </ScrollArea>
                            </DataWrapper>
                        ) : (
                            <div className="flex h-[360px] flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                                <BotIcon className="size-8 opacity-60" />
                                <p>Ask a question about company HR policies.</p>
                                <p className="max-w-sm text-xs">
                                    Answers cite indexed policy documents only. The assistant will refuse to invent
                                    policy when context is missing.
                                </p>
                            </div>
                        )}
                    </div>

                    <form
                        className="flex flex-col gap-2 sm:flex-row sm:items-end"
                        onSubmit={form.handleSubmit((values) => void onSubmit(values))}
                    >
                        <div className="flex-1">
                            <TextField
                                control={form.control}
                                name="question"
                                label="Your question"
                                placeholder="e.g. How many casual leave days do I get?"
                                multiline
                            />
                        </div>
                        <Button type="submit" disabled={ask.isPending} className="sm:mb-0.5">
                            <SendIcon className="size-4" />
                            Ask
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
