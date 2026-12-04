import { describe, expect, it } from "vitest";
import { buildPayslipFileName, generatePayslipPdf } from "@/server/services/payslip-pdf";

describe("buildPayslipFileName", () => {
    it("uses GENEZA_{code}_{YYYYMM}.pdf", () => {
        expect(buildPayslipFileName("C001", 2026, 4)).toBe("GENEZA_C001_202604.pdf");
        expect(buildPayslipFileName("10052", 2026, 10)).toBe("GENEZA_10052_202610.pdf");
    });
});

describe("generatePayslipPdf", () => {
    it("returns a PDF buffer", async () => {
        const buffer = await generatePayslipPdf({
            employee: {
                employeeCode: "C001",
                fullName: "Shantanu Sharma",
                departmentName: "Engineering",
                designationName: "Engineer",
                city: "Lucknow",
            },
            period: { year: 2026, month: 4 },
            amounts: {
                currency: "INR",
                gross: 120000,
                net: 95000,
                basic: 60000,
                hra: 24000,
                allowances: 16000,
                deductions: 25000,
                bonus: 10000,
                exGratia: 0,
            },
        });

        expect(buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
        expect(buffer.byteLength).toBeGreaterThan(500);
    });
});
