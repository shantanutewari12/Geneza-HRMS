/** Company working-time policy. Times are India Standard Time. Moving these into HR settings is a later, small change. */
export const ATTENDANCE_POLICY = {
    /** Shift start/end as "HH:mm" IST. */
    shiftStart: "09:30",
    shiftEnd: "18:30",
    /** Clocking in up to this many minutes after the shift start is still on time. */
    graceMinutes: 15,
    /** Worked minutes needed for a full day / a half day. */
    fullDayMinutes: 8 * 60,
    halfDayMinutes: 4 * 60,
    /** Calendar weekdays that are weekly offs (0 = Sunday ... 6 = Saturday). */
    weeklyOffDays: [0, 6] as readonly number[],
    /** A second punch sooner than this after the previous one is treated as an accidental double tap. */
    minPunchGapSeconds: 60,
    /** Device clocks further than this from the server clock are flagged for HR review. */
    clockSkewToleranceSeconds: 5 * 60,
    /** Queued offline punches are accepted for this long; after that the employee must request a correction. */
    offlinePunchMaxAgeHours: 24,
    /** An offline punch that reached the server later than this is flagged for review. */
    offlineReviewDelayMinutes: 30,
    /** Corrections may be requested for days up to this many days ago. */
    correctionWindowDays: 30,
} as const;

export const PUNCH_KINDS = ["IN", "OUT"] as const;
export type PunchKind = (typeof PUNCH_KINDS)[number];
export const PUNCH_KIND_LABELS: Record<PunchKind, string> = { IN: "Clock in", OUT: "Clock out" };

/** WEB: recorded live. OFFLINE_SYNC: queued on the device and sent later. CORRECTION: created by an approved correction. */
export const PUNCH_SOURCES = ["WEB", "OFFLINE_SYNC", "CORRECTION"] as const;
export type PunchSource = (typeof PUNCH_SOURCES)[number];

export const PUNCH_REVIEW_REASONS = ["CLOCK_SKEW", "FUTURE_DEVICE_TIME", "OFFLINE_DELAY", "NO_LOCATION"] as const;
export type PunchReviewReason = (typeof PUNCH_REVIEW_REASONS)[number];
export const PUNCH_REVIEW_REASON_LABELS: Record<PunchReviewReason, string> = {
    CLOCK_SKEW: "Device clock differs from the server clock",
    FUTURE_DEVICE_TIME: "Device clock was ahead of the server",
    OFFLINE_DELAY: "Recorded offline and synced later",
    NO_LOCATION: "Location was not shared",
};

/**
 * Where the employee was when they tapped. Captured once per punch, never tracked in the background.
 * SHARED: coordinates were captured. DENIED: the browser permission is off. UNAVAILABLE: no fix (timeout, no GPS).
 */
export const LOCATION_STATUSES = ["SHARED", "DENIED", "UNAVAILABLE"] as const;
export type LocationStatus = (typeof LOCATION_STATUSES)[number];

export const CORRECTION_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];
export const CORRECTION_STATUS_LABELS: Record<CorrectionStatus, string> = {
    PENDING: "Pending",
    APPROVED: "Approved",
    REJECTED: "Rejected",
    CANCELLED: "Cancelled",
};

export const DAY_STATUSES = [
    "PRESENT",
    "HALF_DAY",
    "ABSENT",
    "INCOMPLETE",
    "WEEKEND",
    "HOLIDAY",
    "ON_LEAVE",
    "NOT_EMPLOYED",
    "PENDING",
    "IN_PROGRESS",
] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];
export const DAY_STATUS_LABELS: Record<DayStatus, string> = {
    PRESENT: "Present",
    HALF_DAY: "Half day",
    ABSENT: "Absent",
    INCOMPLETE: "Missing clock out",
    WEEKEND: "Weekly off",
    HOLIDAY: "Holiday",
    ON_LEAVE: "On leave",
    NOT_EMPLOYED: "Not employed",
    PENDING: "Not marked",
    IN_PROGRESS: "In progress",
};
