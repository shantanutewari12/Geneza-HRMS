"use client";

import { MegaphoneIcon } from "lucide-react";
import Link from "next/link";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAnnouncementUnreadCount } from "@/features/announcements/hooks/use-announcements";

/** Dashboard card: unread announcement count. */
export function AnnouncementSnapshot() {
    const query = useAnnouncementUnreadCount();

    return (
        <Card>
            <CardHeader>
                <CardTitle>Announcements</CardTitle>
                <CardDescription>Unread company and department notices.</CardDescription>
                <CardAction>
                    <Link href="/announcements" className={buttonVariants({ variant: "outline", size: "sm" })}>
                        <MegaphoneIcon /> View
                    </Link>
                </CardAction>
            </CardHeader>
            <CardContent>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    onRetry={() => void query.refetch()}
                >
                    <p className="text-2xl font-semibold tracking-tight tabular-nums">{query.data?.unread ?? 0}</p>
                    <p className="text-xs text-muted-foreground">Unread</p>
                </DataWrapper>
            </CardContent>
        </Card>
    );
}
