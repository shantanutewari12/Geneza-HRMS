"use client";

import { useEffect, useRef } from "react";

const UNSET = Symbol("chat-scroll-unset");

/**
 * Keeps the chat pinned to the latest message. Scrolls only when `trigger` changes
 * (new message, pending reply, conversation switch) — not on unrelated re-renders.
 */
export function useChatScrollToBottom(trigger: unknown) {
    const bottomRef = useRef<HTMLDivElement>(null);
    const previous = useRef<unknown>(UNSET);

    useEffect(() => {
        if (trigger == null) {
            previous.current = UNSET;
            return;
        }
        if (previous.current === trigger) return;

        const firstScroll = previous.current === UNSET;
        previous.current = trigger;

        const node = bottomRef.current;
        if (!node) return;

        // Wait a frame so newly rendered bubbles are in the layout before scrolling.
        const frame = window.requestAnimationFrame(() => {
            node.scrollIntoView({ behavior: firstScroll ? "auto" : "smooth", block: "end" });
        });
        return () => window.cancelAnimationFrame(frame);
    }, [trigger]);

    return bottomRef;
}
