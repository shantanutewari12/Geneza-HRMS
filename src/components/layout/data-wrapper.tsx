"use client";

import { AlertTriangleIcon, InboxIcon, ShieldAlertIcon } from "lucide-react";
import { Loader } from "@/components/layout/loader";
import { Button } from "@/components/ui/button";
import { ActionError } from "@/lib/actions/action-result";

type DataWrapperProps = {
    isLoading: boolean;
    isError?: boolean;
    error?: unknown;
    isEmpty?: boolean;
    emptyTitle?: string;
    emptyDescription?: string;
    onRetry?: () => void;
    children: React.ReactNode;
};

/** Single place for the loading / error / empty states of any query-backed view. */
export function DataWrapper({
    isLoading,
    isError,
    error,
    isEmpty,
    emptyTitle = "Nothing here yet",
    emptyDescription,
    onRetry,
    children,
}: DataWrapperProps) {
    if (isLoading) return <Loader />;

    if (isError) {
        const message = error instanceof Error ? error.message : "Something went wrong while loading this data.";
        // Retrying cannot fix a permission or missing-record error, so say so plainly instead.
        const code = error instanceof ActionError ? error.code : null;
        if (code === "FORBIDDEN" || code === "NOT_FOUND") {
            return (
                <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
                    <ShieldAlertIcon className="size-8 text-muted-foreground" aria-hidden />
                    <div>
                        <p className="font-medium">{code === "FORBIDDEN" ? "Access denied" : "Not found"}</p>
                        <p className="text-sm text-muted-foreground">{message}</p>
                    </div>
                </div>
            );
        }
        return (
            <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
                <AlertTriangleIcon className="size-8 text-destructive" aria-hidden />
                <div>
                    <p className="font-medium">Unable to load data</p>
                    <p className="text-sm text-muted-foreground">{message}</p>
                </div>
                {onRetry ? (
                    <Button variant="outline" size="sm" onClick={onRetry}>
                        Try again
                    </Button>
                ) : null}
            </div>
        );
    }

    if (isEmpty) {
        return (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
                <InboxIcon className="size-8 text-muted-foreground" aria-hidden />
                <p className="font-medium">{emptyTitle}</p>
                {emptyDescription ? <p className="text-sm text-muted-foreground">{emptyDescription}</p> : null}
            </div>
        );
    }

    return <>{children}</>;
}
