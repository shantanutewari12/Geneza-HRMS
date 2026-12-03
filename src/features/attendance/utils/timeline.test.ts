import { describe, expect, it } from "vitest";
import { istInstant } from "@/features/attendance/utils/ist";
import { buildTimeline } from "@/features/attendance/utils/timeline";

const DATE = "2026-12-10";
const at = (time: string) => istInstant(DATE, time);

describe("buildTimeline", () => {
    it("places the shift band inside the 07:00-21:00 range", () => {
        const { shift } = buildTimeline({ date: DATE, punches: [], now: at("08:00"), isToday: true });
        // 09:30 is 2.5h into a 14h range; 09h long.
        expect(shift.left).toBeCloseTo((2.5 / 14) * 100, 5);
        expect(shift.width).toBeCloseTo((9 / 14) * 100, 5);
    });

    it("draws a worked bar per session and runs an open session up to now", () => {
        const { worked, nowMarker } = buildTimeline({
            date: DATE,
            punches: [
                { kind: "IN", at: at("09:00") },
                { kind: "OUT", at: at("13:00") },
                { kind: "IN", at: at("14:00") },
            ],
            now: at("16:00"),
            isToday: true,
        });
        expect(worked).toHaveLength(2);
        expect(worked[0]?.width).toBeCloseTo((4 / 14) * 100, 5);
        expect(worked[1]?.left).toBeCloseTo((7 / 14) * 100, 5);
        expect(worked[1]?.width).toBeCloseTo((2 / 14) * 100, 5);
        expect(nowMarker).toBeCloseTo((9 / 14) * 100, 5);
    });

    it("clips work outside the range and hides the marker when now is outside it", () => {
        const early = buildTimeline({
            date: DATE,
            punches: [
                { kind: "IN", at: at("05:00") },
                { kind: "OUT", at: at("08:00") },
            ],
            now: at("23:00"),
            isToday: true,
        });
        expect(early.worked[0]).toEqual({ left: 0, width: (1 / 14) * 100 });
        expect(early.nowMarker).toBeNull();
    });

    it("does not stretch an open session or show a marker for a day that is not today", () => {
        const past = buildTimeline({
            date: DATE,
            punches: [{ kind: "IN", at: at("09:00") }],
            now: at("16:00"),
            isToday: false,
        });
        expect(past.worked).toEqual([]);
        expect(past.nowMarker).toBeNull();
    });

    it("labels a handful of hours along the bar", () => {
        const { ticks } = buildTimeline({ date: DATE, punches: [], now: null, isToday: true });
        expect(ticks.map((tick) => tick.label)).toEqual(["9 AM", "12 PM", "3 PM", "6 PM"]);
        expect(ticks[0]?.left).toBeCloseTo((2 / 14) * 100, 5);
    });
});
