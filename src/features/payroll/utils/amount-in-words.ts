const ONES = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
] as const;

const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"] as const;

/** Converts 0–99 into Indian English words. */
function twoDigits(n: number): string {
    if (n < 20) return ONES[n] ?? "";
    const ten = Math.floor(n / 10);
    const one = n % 10;
    return one === 0 ? (TENS[ten] ?? "") : `${TENS[ten]} ${ONES[one]}`;
}

/** Converts 0–999 into Indian English words. */
function threeDigits(n: number): string {
    if (n < 100) return twoDigits(n);
    const hundred = Math.floor(n / 100);
    const rest = n % 100;
    const head = `${ONES[hundred]} Hundred`;
    return rest === 0 ? head : `${head} ${twoDigits(rest)}`;
}

/**
 * Indian-style amount in words for whole rupees (no paise).
 * Example: 50667 → "Fifty Thousand Six Hundred Sixty Seven Rupees"
 */
export function amountInWordsInr(amount: number): string {
    if (!Number.isFinite(amount) || amount < 0) {
        throw new Error("Amount must be a non-negative finite number");
    }

    const rupees = Math.round(amount);
    if (rupees === 0) return "Zero Rupees";
    if (rupees > 9_99_99_99_999) {
        throw new Error("Amount is too large");
    }

    const crore = Math.floor(rupees / 1_00_00_000);
    const lakh = Math.floor((rupees % 1_00_00_000) / 1_00_000);
    const thousand = Math.floor((rupees % 1_00_000) / 1_000);
    const hundred = rupees % 1_000;

    const parts: string[] = [];
    if (crore > 0) parts.push(`${threeDigits(crore)} Crore`);
    if (lakh > 0) parts.push(`${threeDigits(lakh)} Lakh`);
    if (thousand > 0) parts.push(`${threeDigits(thousand)} Thousand`);
    if (hundred > 0) parts.push(threeDigits(hundred));

    return `${parts.join(" ")} Rupees`;
}
