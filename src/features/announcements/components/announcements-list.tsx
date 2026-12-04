"use client";

import { useState } from "react";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useListAnnouncements, useOpenAnnouncement } from "@/features/announcements/hooks/use-announcements";
import { formatDate } from "@/lib/date";
import type { AnnouncementView } from "@/server/services/announcements";

export function AnnouncementsList() {
    const [page, setPage] = useState(1);
    const [active, setActive] = useState<AnnouncementView | null>(null);
    const query = useListAnnouncements({ page, pageSize: 10 });
    const open = useOpenAnnouncement();

    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Announcements</CardTitle>
                    <CardDescription>Company and department notices.</CardDescription>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No announcements"
                        onRetry={() => void query.refetch()}
                    >
                        <ul className="divide-y rounded-lg border">
                            {query.data?.items.map((item) => (
                                <li key={item.id}>
                                    <button
                                        type="button"
                                        className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40"
                                        onClick={() => {
                                            setActive(item);
                                            if (!item.isRead) open.mutate(item.id);
                                        }}
                                    >
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="font-medium">{item.title}</p>
                                                {!item.isRead ? <Badge variant="secondary">Unread</Badge> : null}
                                            </div>
                                            <p className="line-clamp-2 text-sm text-muted-foreground">{item.body}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {item.scopeLabel}
                                                {item.departmentName ? ` · ${item.departmentName}` : ""} ·{" "}
                                                {formatDate(item.publishedAt)}
                                            </p>
                                        </div>
                                        <Button variant="ghost" size="sm" tabIndex={-1}>
                                            Open
                                        </Button>
                                    </button>
                                </li>
                            ))}
                        </ul>
                        {query.data && query.data.totalPages > 1 ? (
                            <div className="mt-4">
                                <CustomPagination
                                    page={query.data.page}
                                    totalPages={query.data.totalPages}
                                    onPageChange={setPage}
                                />
                            </div>
                        ) : null}
                    </DataWrapper>
                </CardContent>
            </Card>

            <Dialog open={Boolean(active)} onOpenChange={(next) => !next && setActive(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{active?.title}</DialogTitle>
                        <DialogDescription>
                            {active?.scopeLabel}
                            {active?.departmentName ? ` · ${active.departmentName}` : ""} ·{" "}
                            {active ? formatDate(active.publishedAt) : ""}
                        </DialogDescription>
                    </DialogHeader>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{active?.body}</p>
                </DialogContent>
            </Dialog>
        </>
    );
}
