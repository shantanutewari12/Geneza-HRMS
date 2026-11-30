import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type DataCardProps = {
    title: string;
    value: React.ReactNode;
    icon?: LucideIcon;
    description?: string;
    isLoading?: boolean;
    className?: string;
};

/** KPI tile used at the top of dashboards. */
export function DataCard({ title, value, icon: Icon, description, isLoading, className }: DataCardProps) {
    return (
        <Card size="sm" className={cn("gap-0", className)}>
            <CardContent className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm text-muted-foreground">{title}</p>
                    {isLoading ? (
                        <Skeleton className="h-8 w-20" />
                    ) : (
                        <p className="text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
                    )}
                    {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
                </div>
                {Icon ? (
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-4" aria-hidden />
                    </div>
                ) : null}
            </CardContent>
        </Card>
    );
}
