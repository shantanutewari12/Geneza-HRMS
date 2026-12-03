import { describe, expect, it } from "vitest";
import { buildPeriodLabel } from "@/features/timesheets/utils/period-label";

describe("buildPeriodLabel", () => {
    it("builds the product label from start date", () => {
        expect(buildPeriodLabel("2026-12-01")).toBe("1 WEEK Dec#26");
        expect(buildPeriodLabel("2026-12-08")).toBe("2 WEEK Dec#26");
        expect(buildPeriodLabel("2026-12-15")).toBe("3 WEEK Dec#26");
        expect(buildPeriodLabel("2026-12-22")).toBe("4 WEEK Dec#26");
        expect(buildPeriodLabel("2026-12-29")).toBe("5 WEEK Dec#26");
        expect(buildPeriodLabel("2025-01-07")).toBe("1 WEEK Jan#25");
        expect(buildPeriodLabel("2025-01-08")).toBe("2 WEEK Jan#25");
    });

    it("rejects bad dates", () => {
        expect(() => buildPeriodLabel("2026-13-01")).toThrow();
        expect(() => buildPeriodLabel("12-01-2026")).toThrow();
    });
});
