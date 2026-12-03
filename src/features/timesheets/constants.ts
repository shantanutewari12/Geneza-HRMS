export const TIMESHEET_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] as const;
export type TimesheetStatus = (typeof TIMESHEET_STATUSES)[number];
export const TIMESHEET_STATUS_LABELS: Record<TimesheetStatus, string> = {
    DRAFT: "Draft",
    SUBMITTED: "Submitted",
    APPROVED: "Approved",
    REJECTED: "Rejected",
};

export const TIMESHEET_PERIOD_STATUSES = ["OPEN", "CLOSED"] as const;
export type TimesheetPeriodStatus = (typeof TIMESHEET_PERIOD_STATUSES)[number];
export const TIMESHEET_PERIOD_STATUS_LABELS: Record<TimesheetPeriodStatus, string> = {
    OPEN: "Open",
    CLOSED: "Closed",
};

/** Editable sheet statuses for daily progress create/update/delete. */
export const EDITABLE_TIMESHEET_STATUSES: readonly TimesheetStatus[] = ["DRAFT", "REJECTED"];

/** Projects HR starts with in development. Production starts empty. Stored in timesheet_groups. */
export const SAMPLE_TIMESHEET_GROUPS = [
    { name: "Platform", isActive: true },
    { name: "Client delivery", isActive: true },
    { name: "Internal ops", isActive: true },
] as const;

export const TIMESHEET_STEPS = [1, 2, 3, 4] as const;
export type TimesheetStep = (typeof TIMESHEET_STEPS)[number];
