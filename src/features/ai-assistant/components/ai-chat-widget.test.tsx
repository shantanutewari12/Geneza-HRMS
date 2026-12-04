// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/ai-assistant/hooks/use-ai-assistant", () => ({
    useAiConversations: () => ({ data: { items: [] }, isLoading: false }),
    useAiConversationThread: () => ({ data: { messages: [] }, isLoading: false }),
    useAskAi: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { AiChatWidget } from "@/features/ai-assistant/components/ai-chat-widget";

describe("AiChatWidget placement", () => {
    it("anchors the floating FAB in the fixed bottom-right corner", () => {
        const { container } = render(<AiChatWidget />);
        const shell = container.firstElementChild as HTMLElement | null;
        expect(shell).toBeTruthy();
        expect(shell!.className).toMatch(/\bfixed\b/);
        expect(shell!.className).toMatch(/\bright-4\b/);
        expect(shell!.className).toMatch(/\bbottom-4\b/);

        const fab = screen.getByRole("button", { name: /open geneza ai/i });
        expect(fab).toBeInTheDocument();
    });
});
