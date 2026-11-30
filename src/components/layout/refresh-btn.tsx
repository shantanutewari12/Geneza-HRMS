"use client";

import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type RefreshBtnProps = { onRefresh: () => void; isRefreshing?: boolean; className?: string };

export function RefreshBtn({ onRefresh, isRefreshing = false, className }: RefreshBtnProps) {
    return (
        <Button
            variant="outline"
            size="icon"
            aria-label="Refresh"
            title="Refresh"
            disabled={isRefreshing}
            onClick={onRefresh}
            className={className}
        >
            <RefreshCwIcon className={cn("size-4", isRefreshing && "animate-spin")} aria-hidden />
        </Button>
    );
}
