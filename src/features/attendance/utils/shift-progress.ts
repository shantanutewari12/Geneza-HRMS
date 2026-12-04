import { ATTENDANCE_POLICY } from "@/features/attendance/constants";
import { istInstant } from "@/features/attendance/utils/ist";

/**
 * How far through the working shift `now` is, as 0–100.
 * Before the shift start → 0; after the shift end → 100; otherwise linear within the window.
 */
export function shiftProgressPercent(
    now: Date,
    dateKey: string,
    policy: { shiftStart: string; shiftEnd: string } = ATTENDANCE_POLICY,
): number {
    const start = istInstant(dateKey, policy.shiftStart).getTime();
    const end = istInstant(dateKey, policy.shiftEnd).getTime();
    if (end <= start) return 0;
    const t = now.getTime();
    if (t <= start) return 0;
    if (t >= end) return 100;
    return ((t - start) / (end - start)) * 100;
}
