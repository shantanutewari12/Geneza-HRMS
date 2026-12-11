"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BotIcon, MessageSquarePlusIcon, SendIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { AiMessageBubble } from "@/features/ai-assistant/components/ai-message-bubble";
import { useAiConversationThread, useAiConversations, useAskAi } from "@/features/ai-assistant/hooks/use-ai-assistant";
import { useChatScrollToBottom } from "@/features/ai-assistant/hooks/use-chat-scroll-to-bottom";
import { cn } from "@/lib/utils";

const askSchema = z.object({
    question: z.string().trim().min(1).max(2000),
});

type AskValues = z.input<typeof askSchema>;

/** Bottom-right floating Geneza AI chat (placement only — not a Messenger clone). */
export function AiChatWidget() {
    const [open, setOpen] = useState(false);
    const [selection, setSelection] = useState<string | null | undefined>(undefined);
    const panelRef = useRef<HTMLDivElement>(null);

    const conversations = useAiConversations({ page: 1, pageSize: 20 });
    const conversationId = selection === undefined ? (conversations.data?.items[0]?.id ?? null) : selection;
    const thread = useAiConversationThread(conversationId);
    const ask = useAskAi();
    const form = useForm<AskValues>({
        resolver: zodResolver(askSchema),
        defaultValues: { question: "" },
    });

    const messages = thread.data?.messages ?? [];
    const lastMessageId = messages.at(-1)?.id ?? null;
    const scrollTrigger = open ? `${conversationId ?? "new"}:${messages.length}:${lastMessageId}:${ask.isPending}` : null;
    const bottomRef = useChatScrollToBottom(scrollTrigger);

    const subtitle = useMemo(() => {
        if (ask.isPending) return "Thinking…";
        if (!conversationId || messages.length === 0) {
            return "Ask about leave, holidays, and other indexed HR policies.";
        }
        return "Grounded in indexed policy documents only.";
    }, [ask.isPending, conversationId, messages.length]);

    useEffect(() => {
        if (!open) return;
        function onKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") setOpen(false);
        }
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open]);

    async function onSubmit(values: AskValues) {
        const result = await ask.mutateAsync({
            question: values.question,
            conversationId: conversationId ?? undefined,
        });
        setSelection(result.conversation.id);
        form.reset({ question: "" });
    }

    return (
        <div className="pointer-events-none fixed right-3 bottom-3 z-50 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-3 sm:right-6 sm:bottom-6">
            {open ? (
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label="Geneza AI assistant"
                    className={cn(
                        "pointer-events-auto flex w-[min(100vw-1.5rem,24rem)] flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl",
                        "h-[min(36rem,calc(100dvh-5.5rem))] animate-in duration-200 zoom-in-95 fade-in slide-in-from-bottom-2",
                    )}
                >
                    <header className="flex items-start gap-2 border-b bg-primary px-3 py-3 text-primary-foreground">
                        <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-foreground/15">
                            <BotIcon className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold">Geneza AI</p>
                            <p className="text-xs text-primary-foreground/80">{subtitle}</p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                            <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                                aria-label="New conversation"
                                onClick={() => setSelection(null)}
                            >
                                <MessageSquarePlusIcon className="size-4" />
                            </Button>
                            <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                                aria-label="Close assistant"
                                onClick={() => setOpen(false)}
                            >
                                <XIcon className="size-4" />
                            </Button>
                        </div>
                    </header>

                    <div className="flex min-h-0 flex-1 flex-col bg-muted/20">
                        <ScrollArea className="h-0 min-h-0 flex-1 px-3 py-3">
                            {messages.length > 0 ? (
                                <div className="space-y-3 pr-2">
                                    {messages.map((message) => (
                                        <AiMessageBubble key={message.id} message={message} />
                                    ))}
                                    {ask.isPending ? (
                                        <p className="px-1 text-xs text-muted-foreground">Thinking…</p>
                                    ) : null}
                                    <div ref={bottomRef} aria-hidden className="h-px w-full" />
                                </div>
                            ) : (
                                <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 px-4 text-center text-sm text-muted-foreground">
                                    <BotIcon className="size-8 opacity-50" />
                                    <p>Ask a question about company HR policies.</p>
                                    <p className="text-xs">
                                        Answers cite indexed documents only — the assistant will not invent policy.
                                    </p>
                                </div>
                            )}
                        </ScrollArea>

                        {conversations.data && conversations.data.items.length > 1 ? (
                            <div className="border-t px-3 py-2">
                                <label className="sr-only" htmlFor="ai-widget-conversation">
                                    Conversation
                                </label>
                                <select
                                    id="ai-widget-conversation"
                                    className="h-8 w-full rounded-md border bg-background px-2 text-xs"
                                    value={conversationId ?? ""}
                                    onChange={(event) => {
                                        const value = event.target.value;
                                        setSelection(value === "" ? null : value);
                                    }}
                                >
                                    <option value="">New conversation</option>
                                    {conversations.data.items.map((item) => (
                                        <option key={item.id} value={item.id}>
                                            {item.title ?? "Untitled"}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : null}

                        <form
                            className="border-t bg-background p-3"
                            onSubmit={form.handleSubmit((values) => void onSubmit(values))}
                        >
                            <div className="flex items-end gap-2">
                                <Textarea
                                    {...form.register("question")}
                                    rows={2}
                                    placeholder="Ask about leave, holidays…"
                                    className="min-h-16 resize-none text-sm"
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter" && !event.shiftKey) {
                                            event.preventDefault();
                                            void form.handleSubmit((values) => void onSubmit(values))();
                                        }
                                    }}
                                />
                                <Button type="submit" size="icon" disabled={ask.isPending} aria-label="Send">
                                    <SendIcon className="size-4" />
                                </Button>
                            </div>
                            {form.formState.errors.question ? (
                                <p className="mt-1 text-xs text-destructive">
                                    {form.formState.errors.question.message}
                                </p>
                            ) : null}
                        </form>
                    </div>
                </div>
            ) : null}

            <Button
                type="button"
                size="icon"
                aria-label={open ? "Close Geneza AI" : "Open Geneza AI"}
                aria-expanded={open}
                className={cn(
                    "pointer-events-auto size-14 rounded-full shadow-lg transition-transform hover:scale-105 [&_svg:not([class*='size-'])]:size-6",
                    open && "ring-2 ring-primary/40 ring-offset-2 ring-offset-background",
                )}
                onClick={() => setOpen((value) => !value)}
            >
                {open ? <XIcon /> : <BotIcon />}
            </Button>
        </div>
    );
}
