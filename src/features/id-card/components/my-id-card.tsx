"use client";

import { DownloadIcon } from "lucide-react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Button } from "@/components/ui/button";
import { IdCardPreview } from "@/features/id-card/components/id-card-preview";
import { useGetMyIdCard } from "@/features/id-card/hooks/use-id-card";

export function MyIdCard() {
    const query = useGetMyIdCard();

    return (
        <DataWrapper
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            onRetry={() => void query.refetch()}
        >
            {query.data ? (
                <div className="flex flex-col items-center gap-4">
                    <IdCardPreview data={query.data} />
                    <Button nativeButton={false} render={<a href="/api/id-card/download" />}>
                        <DownloadIcon /> Download PDF
                    </Button>
                </div>
            ) : null}
        </DataWrapper>
    );
}
