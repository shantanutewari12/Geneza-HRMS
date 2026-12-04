import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

const TONE_BY_STATUS: Record<string, StatusTone> = {
    // positive
    APPROVED: "success",
    PUBLISHED: "success",
    ACTIVE: "success",
    AVAILABLE: "success",
    COMPLETED: "success",
    RESOLVED: "success",
    VERIFIED: "success",
    PRESENT: "success",
    DONE: "success",
    RETURNED: "success",
    INDEXED: "success",
    // waiting on someone
    PENDING: "warning",
    SUBMITTED: "warning",
    IN_REVIEW: "warning",
    REVISION_REQUESTED: "warning",
    LATE: "warning",
    ON_LEAVE: "warning",
    HALF_DAY: "warning",
    HIGH: "warning",
    URGENT: "danger",
    MAINTENANCE: "warning",
    NOT_STARTED: "neutral",
    // in motion
    IN_PROGRESS: "info",
    ASSIGNED: "info",
    OPEN: "info",
    MEDIUM: "info",
    LOW: "neutral",
    CLOSED: "neutral",
    DRAFT: "neutral",
    INTERNAL: "warning",
    RETIRED: "neutral",
    // negative
    REJECTED: "danger",
    CANCELLED: "danger",
    ABSENT: "danger",
    INACTIVE: "danger",
    TERMINATED: "danger",
    OVERDUE: "danger",
    FAILED: "danger",
    ARCHIVED: "neutral",
};

const TONE_CLASSES: Record<StatusTone, string> = {
    success: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400",
    warning: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400",
    danger: "bg-destructive/10 text-destructive dark:bg-destructive/20",
    info: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-400",
    neutral: "bg-secondary text-secondary-foreground",
};

export function getStatusTone(status: string): StatusTone {
    return TONE_BY_STATUS[status.toUpperCase()] ?? "neutral";
}

/** "IN_PROGRESS" -> "In progress" */
export function humanizeStatus(status: string): string {
    const words = status.replaceAll("_", " ").toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
    return (
        <Badge variant="secondary" className={cn(TONE_CLASSES[getStatusTone(status)], className)}>
            {humanizeStatus(status)}
        </Badge>
    );
}
