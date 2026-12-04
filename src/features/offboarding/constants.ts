export const OFFBOARDING_CASE_STATUSES = ["IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export type OffboardingCaseStatus = (typeof OFFBOARDING_CASE_STATUSES)[number];
export const OFFBOARDING_CASE_STATUS_LABELS: Record<OffboardingCaseStatus, string> = {
    IN_PROGRESS: "In progress",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
};

/** Default checklist created when HR opens an offboarding case. */
export const DEFAULT_OFFBOARDING_TASKS = [
    "Return laptop/assets",
    "Revoke access",
    "Knowledge handover",
    "Exit interview",
    "Final settlement note",
    "Collect ID card",
] as const;
