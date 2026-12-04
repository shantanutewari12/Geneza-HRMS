export const PERFORMANCE_CYCLE_STATUSES = ["OPEN", "CLOSED"] as const;
export type PerformanceCycleStatus = (typeof PERFORMANCE_CYCLE_STATUSES)[number];
export const PERFORMANCE_CYCLE_STATUS_LABELS: Record<PerformanceCycleStatus, string> = {
    OPEN: "Open",
    CLOSED: "Closed",
};

export const GOAL_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "DONE", "CANCELLED"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
    NOT_STARTED: "Not started",
    IN_PROGRESS: "In progress",
    DONE: "Done",
    CANCELLED: "Cancelled",
};

export const PERFORMANCE_REVIEW_STATUSES = ["DRAFT", "SUBMITTED", "COMPLETED"] as const;
export type PerformanceReviewStatus = (typeof PERFORMANCE_REVIEW_STATUSES)[number];
export const PERFORMANCE_REVIEW_STATUS_LABELS: Record<PerformanceReviewStatus, string> = {
    DRAFT: "Draft",
    SUBMITTED: "Submitted",
    COMPLETED: "Completed",
};
