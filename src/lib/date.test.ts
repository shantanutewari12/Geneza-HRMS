import { describe, expect, it } from "vitest";
import { APP_TIME_ZONE, formatDate, formatDateTime } from "@/lib/date";

describe("IST date formatting", () => {
    it("uses India Standard Time regardless of the machine's timezone", () => {
        expect(APP_TIME_ZONE).toBe("Asia/Kolkata");
        // 20:00 UTC on 1 Mar is 01:30 on 2 Mar in IST (UTC+5:30), so the calendar day also changes.
        const instant = new Date("2026-03-01T20:00:00Z");
        expect(formatDateTime(instant)).toBe("02 Mar 2026, 01:30");
        expect(formatDate(instant)).toBe("02 Mar 2026");
    });

    it("accepts ISO strings and shows a dash for empty values", () => {
        expect(formatDateTime("2026-03-01T04:30:00Z")).toBe("01 Mar 2026, 10:00");
        expect(formatDateTime(null)).toBe("—");
        expect(formatDate(undefined)).toBe("—");
    });
});
