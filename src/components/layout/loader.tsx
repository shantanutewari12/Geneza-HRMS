import { Loader2Icon } from "lucide-react";
import { cn } from "@/lib/utils";

type LoaderProps = { label?: string; className?: string; fullHeight?: boolean };

export function Loader({ label = "Loading…", className, fullHeight = false }: LoaderProps) {
    return (
        <div
            role="status"
            aria-live="polite"
            className={cn(
                "flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground",
                fullHeight && "min-h-[50vh]",
                className,
            )}
        >
            <Loader2Icon className="size-4 animate-spin" aria-hidden />
            <span>{label}</span>
        </div>
    );
}
