import { describe, expect, it } from "vitest";
import { leaveByDay, leavesOnDate } from "@/features/leave/utils/leave-days";

describe("leaveByDay", () => {
    it("marks every day of a request, clipped to the range asked for", () => {
        const days = leaveByDay(
            [{ startDate: "2026-11-30", endDate: "2026-12-02", dayPart: "FULL", name: "Casual leave" }],
            "2026-12-01",
            "2026-12-31",
        );
        expect([...days.keys()]).toEqual(["2026-12-01", "2026-12-02"]);
        expect(days.get("2026-12-01")).toEqual({ name: "Casual leave", dayPart: "FULL" });
    });

    it("keeps the first request when two share a day", () => {
        const days = leaveByDay(
            [
                { startDate: "2026-12-10", endDate: "2026-12-10", dayPart: "FIRST_HALF", name: "Sick leave" },
                { startDate: "2026-12-10", endDate: "2026-12-10", dayPart: "SECOND_HALF", name: "Casual leave" },
            ],
            "2026-12-01",
            "2026-12-31",
        );
        expect(days.size).toBe(1);
        expect(days.get("2026-12-10")?.name).toBe("Sick leave");
    });

    it("is empty when nothing falls in the range", () => {
        expect(
            leaveByDay(
                [{ startDate: "2027-01-05", endDate: "2027-01-06", dayPart: "FULL", name: "Casual leave" }],
                "2026-12-01",
                "2026-12-31",
            ).size,
        ).toBe(0);
    });
});

describe("leavesOnDate", () => {
    const leaves = [
        { id: "a", startDate: "2026-12-14", endDate: "2026-12-16" },
        { id: "b", startDate: "2026-12-16", endDate: "2026-12-16" },
        { id: "c", startDate: "2026-12-20", endDate: "2026-12-21" },
    ];

    it("returns the requests covering the date, both ends included", () => {
        expect(leavesOnDate(leaves, "2026-12-14").map((leave) => leave.id)).toEqual(["a"]);
        expect(leavesOnDate(leaves, "2026-12-16").map((leave) => leave.id)).toEqual(["a", "b"]);
        expect(leavesOnDate(leaves, "2026-12-17")).toEqual([]);
    });
});
