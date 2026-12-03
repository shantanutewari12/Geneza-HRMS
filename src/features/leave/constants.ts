/** Company leave rules that are not per leave type. Per-type rules (allowance, notice, ...) live in `leave_types`. */
export const LEAVE_POLICY = {
    /**
     * Team leads hold delegated, limited approval: they can decide short leave for the people they lead. Anything longer
     * goes to the reporting manager (or HR).
     */
    teamLeadMaxDays: 2,
    /** The longest single request, a sanity limit against typos like a year-long leave. */
    maxRequestDays: 90,
    /** How far back a balance can be viewed or adjusted. */
    firstYear: 2000,
} as const;

export const LEAVE_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];
export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
    PENDING: "Pending",
    APPROVED: "Approved",
    REJECTED: "Rejected",
    CANCELLED: "Cancelled",
};

/** Whether a request covers whole days, or one half of a single day. Multi-day requests are always FULL. */
export const LEAVE_DAY_PARTS = ["FULL", "FIRST_HALF", "SECOND_HALF"] as const;
export type LeaveDayPart = (typeof LEAVE_DAY_PARTS)[number];
export const LEAVE_DAY_PART_LABELS: Record<LeaveDayPart, string> = {
    FULL: "Full day",
    FIRST_HALF: "First half",
    SECOND_HALF: "Second half",
};

/** Leave types HR starts with in development. Production starts empty: HR sets its own policy. */
export const SAMPLE_LEAVE_TYPES = [
    {
        code: "CL",
        name: "Casual leave",
        description: "Short personal time off.",
        annualDays: 12,
        carryForwardMax: 0,
        isPaid: true,
        allowHalfDay: true,
        countNonWorkingDays: false,
        minNoticeDays: 0,
        maxPastDays: 7,
        maxConsecutiveDays: 5,
        applicableGender: null,
        isActive: true,
    },
    {
        code: "SL",
        name: "Sick leave",
        description: "Illness or medical appointments.",
        annualDays: 10,
        carryForwardMax: 0,
        isPaid: true,
        allowHalfDay: true,
        countNonWorkingDays: false,
        minNoticeDays: 0,
        maxPastDays: 30,
        maxConsecutiveDays: null,
        applicableGender: null,
        isActive: true,
    },
    {
        code: "EL",
        name: "Earned leave",
        description: "Planned vacation. Unused days carry forward up to a limit.",
        annualDays: 15,
        carryForwardMax: 10,
        isPaid: true,
        allowHalfDay: false,
        countNonWorkingDays: false,
        minNoticeDays: 3,
        maxPastDays: 0,
        maxConsecutiveDays: 15,
        applicableGender: null,
        isActive: true,
    },
    {
        code: "LOP",
        name: "Unpaid leave",
        description: "Leave without pay. No balance limit.",
        annualDays: null,
        carryForwardMax: 0,
        isPaid: false,
        allowHalfDay: true,
        countNonWorkingDays: false,
        minNoticeDays: 0,
        maxPastDays: 7,
        maxConsecutiveDays: null,
        applicableGender: null,
        isActive: true,
    },
] as const;
