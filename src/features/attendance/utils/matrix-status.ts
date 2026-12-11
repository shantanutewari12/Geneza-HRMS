import type { DayStatus } from "@/features/attendance/constants";

/** Display codes for the monthly attendance matrix. Mapped from existing DayStatus + flags only. */
export const MATRIX_CODES = ["P", "A", "LATE", "H", "WO", "OL", "LWP", "NA", "-"] as const;
export type MatrixCode = (typeof MATRIX_CODES)[number];

export const MATRIX_CODE_LABELS: Record<MatrixCode, string> = {
    P: "Present",
    A: "Absent",
    LATE: "Late",
    H: "Holiday",
    WO: "Week Off",
    OL: "On Leave",
    LWP: "LWP",
    NA: "Not Applicable",
    "-": "Not marked",
};

/** Soft badge classes shared by matrix cells and the legend (light + dark). */
export const MATRIX_TONE: Record<Exclude<MatrixCode, "-">, string> = {
    P: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400",
    A: "bg-destructive/10 text-destructive dark:bg-destructive/20",
    LATE: "bg-orange-500/10 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400",
    H: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-400",
    WO: "bg-violet-500/10 text-violet-700 dark:bg-violet-500/20 dark:text-violet-400",
    OL: "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
    LWP: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400",
    NA: "bg-secondary text-muted-foreground",
};

export const MATRIX_LEGEND: readonly { code: Exclude<MatrixCode, "-">; label: string }[] = [
    { code: "P", label: "Present" },
    { code: "A", label: "Absent" },
    { code: "LATE", label: "Late" },
    { code: "H", label: "Holiday" },
    { code: "WO", label: "Week Off" },
    { code: "OL", label: "On Leave" },
    { code: "LWP", label: "LWP" },
    { code: "NA", label: "Not Applicable" },
];

export type MatrixDayInput = {
    status: DayStatus;
    late: boolean;
    leaveIsPaid?: boolean | null;
};

/**
 * Maps an evaluated day onto a matrix badge code. Does not invent attendance rules — only display codes
 * from statuses the system already computes.
 */
export function toMatrixCode(day: MatrixDayInput): MatrixCode {
    const { status, late, leaveIsPaid } = day;

    if (status === "NOT_EMPLOYED") return "NA";
    if (status === "HOLIDAY") return "H";
    if (status === "WEEKEND") return "WO";
    if (status === "ON_LEAVE") return leaveIsPaid === false ? "LWP" : "OL";
    if (status === "PENDING") return "-";
    if (status === "ABSENT") return "A";
    if (status === "INCOMPLETE" && !late) return "A";

    if (
        late &&
        (status === "PRESENT" || status === "HALF_DAY" || status === "IN_PROGRESS" || status === "INCOMPLETE")
    ) {
        return "LATE";
    }

    if (status === "PRESENT" || status === "HALF_DAY" || status === "IN_PROGRESS") return "P";

    return "-";
}

export type MatrixSummary = {
    present: number;
    absent: number;
    late: number;
    holiday: number;
    weekOff: number;
    onLeave: number;
    lwp: number;
    /** Present + Absent + Late (worked / expected working outcomes). */
    totalWorkingDays: number;
};

/** Count columns for the Summary toggle — derived only from matrix codes of existing days. */
export function summariseMatrixDays(days: readonly MatrixDayInput[]): MatrixSummary {
    const counts: MatrixSummary = {
        present: 0,
        absent: 0,
        late: 0,
        holiday: 0,
        weekOff: 0,
        onLeave: 0,
        lwp: 0,
        totalWorkingDays: 0,
    };
    for (const day of days) {
        const code = toMatrixCode(day);
        switch (code) {
            case "P":
                counts.present += 1;
                counts.totalWorkingDays += 1;
                break;
            case "A":
                counts.absent += 1;
                counts.totalWorkingDays += 1;
                break;
            case "LATE":
                counts.late += 1;
                counts.totalWorkingDays += 1;
                break;
            case "H":
                counts.holiday += 1;
                break;
            case "WO":
                counts.weekOff += 1;
                break;
            case "OL":
                counts.onLeave += 1;
                break;
            case "LWP":
                counts.lwp += 1;
                break;
            default:
                break;
        }
    }
    return counts;
}

/** True when any day in the month maps to the requested matrix code. */
export function monthHasMatrixCode(days: readonly MatrixDayInput[], code: MatrixCode): boolean {
    return days.some((day) => toMatrixCode(day) === code);
}
