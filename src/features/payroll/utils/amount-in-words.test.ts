import { describe, expect, it } from "vitest";
import { amountInWordsInr } from "@/features/payroll/utils/amount-in-words";

describe("amountInWordsInr", () => {
    it("formats Indian-style rupee words", () => {
        expect(amountInWordsInr(0)).toBe("Zero Rupees");
        expect(amountInWordsInr(50667)).toBe("Fifty Thousand Six Hundred Sixty Seven Rupees");
        expect(amountInWordsInr(95000)).toBe("Ninety Five Thousand Rupees");
        expect(amountInWordsInr(100000)).toBe("One Lakh Rupees");
        expect(amountInWordsInr(120000)).toBe("One Lakh Twenty Thousand Rupees");
        expect(amountInWordsInr(1_25_00_000)).toBe("One Crore Twenty Five Lakh Rupees");
    });

    it("rounds to nearest rupee", () => {
        expect(amountInWordsInr(10.4)).toBe("Ten Rupees");
        expect(amountInWordsInr(10.6)).toBe("Eleven Rupees");
    });

    it("rejects invalid amounts", () => {
        expect(() => amountInWordsInr(-1)).toThrow(/non-negative/);
        expect(() => amountInWordsInr(Number.NaN)).toThrow(/non-negative/);
    });
});
