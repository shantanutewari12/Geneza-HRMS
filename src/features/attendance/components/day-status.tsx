import { Badge } from "@/components/ui/badge";
import { DAY_STATUS_LABELS, type DayStatus } from "@/features/attendance/constants";
import { cn } from "@/lib/utils";

type DayTone = {
    /** Pill for a status label. */
    badge: string;
    /** Calendar cell: border and background. */
    cell: string;
    /** Small status dot. */
    dot: string;
    /** Soft panel behind a status headline. */
    panel: string;
    /** Strong text colour for the status. */
    text: string;
};

/** Colours shared by the calendar cells, the status badges and the day panel. */
export const DAY_TONE: Record<DayStatus, DayTone> = {
    PRESENT: {
        badge: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400",
        cell: "border-emerald-500/25 bg-emerald-500/8 hover:bg-emerald-500/14",
        dot: "bg-emerald-500",
        panel: "border-emerald-500/25 bg-emerald-500/8",
        text: "text-emerald-700 dark:text-emerald-400",
    },
    HALF_DAY: {
        badge: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400",
        cell: "border-amber-500/25 bg-amber-500/8 hover:bg-amber-500/14",
        dot: "bg-amber-500",
        panel: "border-amber-500/25 bg-amber-500/8",
        text: "text-amber-700 dark:text-amber-400",
    },
    ABSENT: {
        badge: "bg-destructive/10 text-destructive dark:bg-destructive/20",
        cell: "border-destructive/25 bg-destructive/8 hover:bg-destructive/14",
        dot: "bg-destructive",
        panel: "border-destructive/25 bg-destructive/8",
        text: "text-destructive",
    },
    INCOMPLETE: {
        badge: "bg-orange-500/10 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400",
        cell: "border-orange-500/25 bg-orange-500/8 hover:bg-orange-500/14",
        dot: "bg-orange-500",
        panel: "border-orange-500/25 bg-orange-500/8",
        text: "text-orange-700 dark:text-orange-400",
    },
    WEEKEND: {
        badge: "bg-secondary text-secondary-foreground",
        cell: "border-transparent bg-muted/70 text-muted-foreground hover:bg-muted",
        dot: "bg-muted-foreground/40",
        panel: "border-transparent bg-muted/60",
        text: "text-muted-foreground",
    },
    HOLIDAY: {
        badge: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-400",
        cell: "border-sky-500/25 bg-sky-500/10 hover:bg-sky-500/16",
        dot: "bg-sky-500",
        panel: "border-sky-500/25 bg-sky-500/10",
        text: "text-sky-700 dark:text-sky-400",
    },
    ON_LEAVE: {
        badge: "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
        cell: "border-indigo-500/25 bg-indigo-500/8 hover:bg-indigo-500/14",
        dot: "bg-indigo-500",
        panel: "border-indigo-500/25 bg-indigo-500/8",
        text: "text-indigo-700 dark:text-indigo-300",
    },
    NOT_EMPLOYED: {
        badge: "bg-secondary text-muted-foreground",
        cell: "border-transparent bg-transparent opacity-40",
        dot: "bg-transparent",
        panel: "border-transparent bg-muted/40",
        text: "text-muted-foreground",
    },
    IN_PROGRESS: {
        badge: "bg-violet-500/10 text-violet-700 dark:bg-violet-500/20 dark:text-violet-400",
        cell: "border-violet-500/25 bg-violet-500/8 hover:bg-violet-500/14",
        dot: "bg-violet-500",
        panel: "border-violet-500/25 bg-violet-500/8",
        text: "text-violet-700 dark:text-violet-400",
    },
    PENDING: {
        badge: "bg-secondary text-secondary-foreground",
        cell: "border-border bg-card hover:bg-muted/50",
        dot: "bg-muted-foreground/30",
        panel: "border-transparent bg-muted/40",
        text: "text-muted-foreground",
    },
};

export function DayStatusBadge({ status, className }: { status: DayStatus; className?: string }) {
    return (
        <Badge variant="secondary" className={cn(DAY_TONE[status].badge, className)}>
            {DAY_STATUS_LABELS[status]}
        </Badge>
    );
}
