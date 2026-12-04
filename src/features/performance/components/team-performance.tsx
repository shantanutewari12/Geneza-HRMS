"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { TextField } from "@/components/layout/form-fields";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCompletePerformanceReview, useTeamPerformance } from "@/features/performance/hooks/use-performance";

const feedbackSchema = z.object({
    managerFeedback: z.string().trim().min(1).max(10_000),
});

type FeedbackValues = z.input<typeof feedbackSchema>;

export function TeamPerformance() {
    const [page, setPage] = useState(1);
    const [reviewId, setReviewId] = useState<string | null>(null);
    const query = useTeamPerformance({ page, pageSize: 10 });
    const complete = useCompletePerformanceReview();
    const form = useForm<FeedbackValues>({
        resolver: zodResolver(feedbackSchema),
        defaultValues: { managerFeedback: "" },
    });

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">
                        Team performance{query.data?.cycle ? ` · ${query.data.cycle.label}` : ""}
                    </CardTitle>
                    <CardDescription>
                        Review goals and complete submitted self-reviews for your reports.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.cycle || !query.data.items.length}
                        emptyTitle={query.data?.cycle ? "No team members in scope" : "No open cycle"}
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Employee</TableHead>
                                    <TableHead>Goals</TableHead>
                                    <TableHead>Review</TableHead>
                                    <TableHead className="w-36" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((item) => (
                                    <TableRow key={item.employeeId}>
                                        <TableCell className="font-medium">{item.employeeName}</TableCell>
                                        <TableCell>{item.goalCount}</TableCell>
                                        <TableCell>
                                            {item.status ? <StatusBadge status={item.status} /> : "—"}
                                        </TableCell>
                                        <TableCell>
                                            {item.reviewId && item.status === "SUBMITTED" ? (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => setReviewId(item.reviewId)}
                                                >
                                                    Complete
                                                </Button>
                                            ) : null}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        <CustomPagination page={page} totalPages={query.data?.totalPages ?? 1} onPageChange={setPage} />
                    </DataWrapper>
                </CardContent>
            </Card>

            <Dialog
                open={Boolean(reviewId)}
                onOpenChange={(next) => {
                    if (!next) setReviewId(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Complete review</DialogTitle>
                        <DialogDescription>Add manager feedback and mark the review complete.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            if (!reviewId) return;
                            await complete.mutateAsync({
                                reviewId,
                                managerFeedback: values.managerFeedback,
                            });
                            form.reset();
                            setReviewId(null);
                        })}
                    >
                        <TextField control={form.control} name="managerFeedback" label="Manager feedback" multiline />
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setReviewId(null)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={complete.isPending}>
                                Complete
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
