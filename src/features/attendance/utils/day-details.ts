import { formatMinutes, type DayRecord } from "@/features/attendance/utils/attendance-rules";
import { formatPlace, type Place } from "@/features/attendance/utils/place";

type DayLike = Pick<DayRecord, "status" | "workedMinutes" | "holidayName" | "clockedIn" | "leaveName" | "leaveDayPart">;

/** The headline and a line of detail for the selected-day panel. */
export function describeDay(day: DayLike): { title: string; hint: string } {
    const worked = `Worked ${formatMinutes(day.workedMinutes)}`;
    switch (day.status) {
        case "PRESENT":
            return { title: "Present", hint: worked };
        case "HALF_DAY":
            return { title: "Half day", hint: worked };
        case "ABSENT":
            return { title: "Absent", hint: "No attendance was recorded" };
        case "INCOMPLETE":
            return { title: "Missing clock out", hint: "Request a correction to add it" };
        case "IN_PROGRESS":
            return day.clockedIn
                ? { title: "Working now", hint: `${worked} so far` }
                : { title: "In progress", hint: day.workedMinutes > 0 ? `${worked} so far` : "Not clocked in yet" };
        case "HOLIDAY":
            return { title: day.holidayName ?? "Holiday", hint: "Company holiday" };
        case "WEEKEND":
            return { title: "Weekly off", hint: "No attendance expected" };
        case "ON_LEAVE":
            return { title: day.leaveName ?? "On leave", hint: "Approved leave" };
        case "NOT_EMPLOYED":
            return { title: "Not employed", hint: "Outside your employment dates" };
        case "PENDING":
            return { title: "Not marked yet", hint: "Nothing recorded for this day" };
    }
}

/** The short text under the date in a calendar cell. Empty for days with nothing to say. */
export function calendarCellLabel(day: DayLike): string {
    if (day.status === "HOLIDAY") return day.holidayName ?? "Holiday";
    if (day.status === "WEEKEND") return "Weekly off";
    if (day.status === "ON_LEAVE") return day.leaveName ?? "On leave";
    if (day.workedMinutes > 0 && day.status !== "PENDING") return formatMinutes(day.workedMinutes);
    if (day.status === "ABSENT") return "Absent";
    if (day.status === "INCOMPLETE") return "No clock out";
    return "";
}

type LocatedPunch = {
    location: ({ status: "SHARED" | "DENIED" | "UNAVAILABLE"; accuracyM: number | null } & Place) | null;
};

/**
 * Where the day's punches were made. Corrections carry no capture at all, so they are neither a place nor a miss.
 * A shared position that could not be named (lookup failed) counts as "without a place".
 */
export function summariseLocations(punches: readonly LocatedPunch[]): {
    places: string[];
    bestAccuracyM: number | null;
    withoutLocation: number;
} {
    const places: string[] = [];
    let bestAccuracyM: number | null = null;
    let withoutLocation = 0;

    for (const { location } of punches) {
        if (!location) continue;
        const place = location.status === "SHARED" ? formatPlace(location) : null;
        if (place) {
            if (!places.includes(place)) places.push(place);
        } else {
            withoutLocation += 1;
        }
        if (location.status === "SHARED" && location.accuracyM !== null) {
            bestAccuracyM = bestAccuracyM === null ? location.accuracyM : Math.min(bestAccuracyM, location.accuracyM);
        }
    }
    return { places, bestAccuracyM, withoutLocation };
}

/** "Good (±20 m)": how much to trust the position the browser gave. */
export function accuracyLabel(accuracyM: number | null): string | null {
    if (accuracyM === null) return null;
    const metres = Math.round(accuracyM);
    const rating = metres <= 50 ? "Good" : metres <= 200 ? "Fair" : "Low";
    return `${rating} (±${metres} m)`;
}
