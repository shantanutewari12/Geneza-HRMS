import { describe, expect, it } from "vitest";
import { buildAiChitchatReply, isAiChitchatMessage } from "@/server/ai/chitchat";

describe("isAiChitchatMessage", () => {
    it("recognises greetings and thanks", () => {
        for (const message of [
            "hey",
            "Hey!",
            "hiee",
            "hii",
            "hello",
            "hi there",
            "thanks",
            "thank you",
            "good morning",
        ]) {
            expect(isAiChitchatMessage(message), message).toBe(true);
        }
    });

    it("does not treat policy questions as chitchat", () => {
        for (const message of [
            "How many casual leave days do I get?",
            "leave policy",
            "What is the holiday list?",
            "hey, how many leave days?",
        ]) {
            expect(isAiChitchatMessage(message), message).toBe(false);
        }
    });
});

describe("buildAiChitchatReply", () => {
    it("returns a friendly non-policy reply", () => {
        expect(buildAiChitchatReply("hey")).toMatch(/Geneza AI/i);
        expect(buildAiChitchatReply("thanks")).toMatch(/welcome/i);
    });
});
