import { describe, expect, it } from "vitest";
import { formatDays, formatLeavePeriod } from "@/features/leave/utils/leave-format";

describe("formatDays", () => {
    it("pluralises and keeps half days", () => {
        expect(formatDays(1)).toBe("1 day");
        expect(formatDays(0.5)).toBe("0.5 days");
        expect(formatDays(3)).toBe("3 days");
    });
});

describe("formatLeavePeriod", () => {
    it("shows one date in full, with the half when it is a half day", () => {
        expect(formatLeavePeriod({ startDate: "2026-12-14", endDate: "2026-12-14" })).toBe("Mon, 14 Dec 2026");
        expect(formatLeavePeriod({ startDate: "2026-12-14", endDate: "2026-12-14", dayPart: "SECOND_HALF" })).toBe(
            "Mon, 14 Dec 2026 · Second half",
        );
    });

    it("compresses a range inside one month", () => {
        expect(formatLeavePeriod({ startDate: "2026-12-14", endDate: "2026-12-16" })).toBe("14 – 16 Dec 2026");
    });

    it("names both months when the range crosses one", () => {
        expect(formatLeavePeriod({ startDate: "2026-11-28", endDate: "2026-12-02" })).toBe("28 Nov – 02 Dec 2026");
    });
});
