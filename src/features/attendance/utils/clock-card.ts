import { ATTENDANCE_POLICY } from "@/features/attendance/constants";
import { istMinutesOfDay } from "@/features/attendance/utils/ist";

const toMinutes = (time: string) => {
    const [hours = "0", minutes = "0"] = time.split(":");
    return Number(hours) * 60 + Number(minutes);
};

/** "Good morning" until noon, "Good afternoon" until 5 pm, "Good evening" after, by the IST clock. */
export function greetingFor(now: Date): string {
    const minutes = istMinutesOfDay(now);
    if (minutes < 12 * 60) return "Good morning";
    if (minutes < 17 * 60) return "Good afternoon";
    return "Good evening";
}

export type ArrivalHint = { tone: "ok" | "late"; text: string };

/**
 * What the card says under the clock before someone has clocked in: "On time" while clocking in now would still be
 * inside the grace period, otherwise how far past the shift start it is.
 */
export function arrivalHint(now: Date, policy = ATTENDANCE_POLICY): ArrivalHint {
    const minutes = istMinutesOfDay(now);
    const start = toMinutes(policy.shiftStart);
    if (minutes <= start + policy.graceMinutes) return { tone: "ok", text: "On time" };
    const late = minutes - start;
    const hours = Math.floor(late / 60);
    const rest = late % 60;
    return { tone: "late", text: `Late by ${hours > 0 ? `${hours} h ${rest} min` : `${rest} min`}` };
}

/** The welcome line under the greeting. */
export function welcomeLine({ clockedIn, hasPunches }: { clockedIn: boolean; hasPunches: boolean }): string {
    if (clockedIn) return "Have a great day at work!";
    return hasPunches ? "Welcome back. Clock in when you are ready." : "Begin another great day by clocking in.";
}
