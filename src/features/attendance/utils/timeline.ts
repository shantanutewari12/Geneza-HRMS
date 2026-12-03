import { ATTENDANCE_POLICY } from "@/features/attendance/constants";
import { buildSessions, type PunchLike } from "@/features/attendance/utils/attendance-rules";
import { istInstant } from "@/features/attendance/utils/ist";

/** The hours of the day the timeline bar covers (IST). Anything outside is clipped. */
export const TIMELINE_RANGE = { startHour: 7, endHour: 21 } as const;

export type TimelineBar = { left: number; width: number };
export type TimelineTick = { label: string; left: number };
export type Timeline = {
    /** The working shift, as a band behind the worked time. */
    shift: TimelineBar;
    /** One bar per clock in / clock out pair. An open session runs up to `now`. */
    worked: TimelineBar[];
    /** Where "now" is, or null when it is outside the range or the date is not today. */
    nowMarker: number | null;
    ticks: TimelineTick[];
};

const pad = (hour: number) => String(hour).padStart(2, "0");
const tickLabel = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? "AM" : "PM"}`;

/**
 * Geometry for the day bar on the clock-in card, as percentages of its width, so the component only has to place
 * elements. Kept out of the component so the clipping rules can be tested.
 */
export function buildTimeline({
    date,
    punches,
    now,
    isToday,
    policy = ATTENDANCE_POLICY,
}: {
    date: string;
    punches: readonly PunchLike[];
    now: Date | null;
    isToday: boolean;
    policy?: Pick<typeof ATTENDANCE_POLICY, "shiftStart" | "shiftEnd">;
}): Timeline {
    const start = istInstant(date, `${pad(TIMELINE_RANGE.startHour)}:00`).getTime();
    const end = istInstant(date, `${pad(TIMELINE_RANGE.endHour)}:00`).getTime();
    const span = end - start;
    const position = (time: number) => Math.min(100, Math.max(0, ((time - start) / span) * 100));
    const bar = (from: number, to: number): TimelineBar | null => {
        const left = position(from);
        const width = position(to) - left;
        return width > 0 ? { left, width } : null;
    };

    const shift = bar(istInstant(date, policy.shiftStart).getTime(), istInstant(date, policy.shiftEnd).getTime());

    const worked: TimelineBar[] = [];
    for (const session of buildSessions(punches).sessions) {
        const sessionEnd = session.end ?? (isToday && now ? now : null);
        if (!sessionEnd) continue;
        const piece = bar(session.start.getTime(), sessionEnd.getTime());
        if (piece) worked.push(piece);
    }

    const nowTime = now?.getTime() ?? null;
    const nowMarker = isToday && nowTime !== null && nowTime >= start && nowTime <= end ? position(nowTime) : null;

    const ticks: TimelineTick[] = [];
    for (let hour = TIMELINE_RANGE.startHour + 2; hour < TIMELINE_RANGE.endHour; hour += 3) {
        ticks.push({ label: tickLabel(hour), left: position(istInstant(date, `${pad(hour)}:00`).getTime()) });
    }

    return { shift: shift ?? { left: 0, width: 0 }, worked, nowMarker, ticks };
}
