export const HELPDESK_CATEGORIES = ["IT", "HR", "ADMIN"] as const;
export type HelpdeskCategory = (typeof HELPDESK_CATEGORIES)[number];
export const HELPDESK_CATEGORY_LABELS: Record<HelpdeskCategory, string> = {
    IT: "IT",
    HR: "HR",
    ADMIN: "Admin",
};

export const HELPDESK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type HelpdeskPriority = (typeof HELPDESK_PRIORITIES)[number];
export const HELPDESK_PRIORITY_LABELS: Record<HelpdeskPriority, string> = {
    LOW: "Low",
    MEDIUM: "Medium",
    HIGH: "High",
    URGENT: "Urgent",
};

export const HELPDESK_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", "CANCELLED"] as const;
export type HelpdeskStatus = (typeof HELPDESK_STATUSES)[number];
export const HELPDESK_STATUS_LABELS: Record<HelpdeskStatus, string> = {
    OPEN: "Open",
    IN_PROGRESS: "In progress",
    RESOLVED: "Resolved",
    CLOSED: "Closed",
    CANCELLED: "Cancelled",
};
