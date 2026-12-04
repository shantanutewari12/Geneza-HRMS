import { describe, expect, it } from "vitest";
import { buildPayrollPeriodLabel, formatMoney } from "@/features/payroll/utils/payroll-format";

describe("buildPayrollPeriodLabel", () => {
    it("builds MMM YYYY labels", () => {
        expect(buildPayrollPeriodLabel(2026, 12)).toBe("Dec 2026");
        expect(buildPayrollPeriodLabel(2026, 1)).toBe("Jan 2026");
    });

    it("rejects invalid month or year", () => {
        expect(() => buildPayrollPeriodLabel(2026, 0)).toThrow(/month/);
        expect(() => buildPayrollPeriodLabel(1999, 6)).toThrow(/year/);
    });
});

describe("formatMoney", () => {
    it("formats with two decimals and currency", () => {
        expect(formatMoney(1234.5)).toBe("INR 1,234.50");
        expect(formatMoney(0)).toBe("INR 0.00");
    });
});
