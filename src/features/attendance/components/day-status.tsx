import { Badge } from "@/components/ui/badge";
import { DAY_STATUS_LABELS, type DayStatus } from "@/features/attendance/constants";
import { cn } from "@/lib/utils";

/** Colours shared by the calendar cells and the status badges. */
export const DAY_TONE: Record<DayStatus, { badge: string; cell: string; dot: string }> = {
    PRESENT: {
        badge: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400",
        cell: "border-emerald-500/30 bg-emerald-500/5",
        dot: "bg-emerald-500",
    },
    HALF_DAY: {
        badge: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400",
        cell: "border-amber-500/30 bg-amber-500/5",
        dot: "bg-amber-500",
    },
    ABSENT: {
        badge: "bg-destructive/10 text-destructive dark:bg-destructive/20",
        cell: "border-destructive/30 bg-destructive/5",
        dot: "bg-destructive",
    },
    INCOMPLETE: {
        badge: "bg-orange-500/10 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400",
        cell: "border-orange-500/30 bg-orange-500/5",
        dot: "bg-orange-500",
    },
    WEEKEND: { badge: "bg-secondary text-secondary-foreground", cell: "bg-muted/40", dot: "bg-muted-foreground/40" },
    HOLIDAY: {
        badge: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-400",
        cell: "border-sky-500/30 bg-sky-500/5",
        dot: "bg-sky-500",
    },
    NOT_EMPLOYED: { badge: "bg-secondary text-muted-foreground", cell: "opacity-50", dot: "bg-transparent" },
    IN_PROGRESS: {
        badge: "bg-violet-500/10 text-violet-700 dark:bg-violet-500/20 dark:text-violet-400",
        cell: "border-violet-500/30 bg-violet-500/5",
        dot: "bg-violet-500",
    },
    PENDING: { badge: "bg-secondary text-secondary-foreground", cell: "", dot: "bg-muted-foreground/30" },
};

export function DayStatusBadge({ status, className }: { status: DayStatus; className?: string }) {
    return (
        <Badge variant="secondary" className={cn(DAY_TONE[status].badge, className)}>
            {DAY_STATUS_LABELS[status]}
        </Badge>
    );
}
