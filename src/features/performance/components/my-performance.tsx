"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { TextField } from "@/components/layout/form-fields";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    useCreateGoal,
    useMyPerformance,
    useSaveSelfReview,
    useSubmitSelfReview,
    useUpdateGoal,
} from "@/features/performance/hooks/use-performance";

const goalSchema = z.object({
    title: z.string().trim().min(1).max(160),
    description: z.string().optional(),
});

const reviewSchema = z.object({
    selfReview: z.string().trim().min(1).max(10_000),
});

type GoalValues = z.input<typeof goalSchema>;
type ReviewValues = z.input<typeof reviewSchema>;

export function MyPerformance() {
    const query = useMyPerformance({});
    const createGoal = useCreateGoal();
    const updateGoal = useUpdateGoal();
    const saveReview = useSaveSelfReview();
    const submitReview = useSubmitSelfReview();
    const goalForm = useForm<GoalValues>({
        resolver: zodResolver(goalSchema),
        defaultValues: { title: "", description: "" },
    });
    const reviewForm = useForm<ReviewValues>({
        resolver: zodResolver(reviewSchema),
        defaultValues: { selfReview: "" },
    });

    useEffect(() => {
        reviewForm.reset({ selfReview: query.data?.review?.selfReview ?? "" });
    }, [query.data?.review?.selfReview, reviewForm]);

    const cycle = query.data?.cycle;
    const canEdit = cycle?.status === "OPEN";
    const reviewLocked = query.data?.review?.status === "SUBMITTED" || query.data?.review?.status === "COMPLETED";

    return (
        <DataWrapper
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            isEmpty={false}
            onRetry={() => void query.refetch()}
        >
            <div className="space-y-4">
                {!cycle ? (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">No open cycle</CardTitle>
                            <CardDescription>HR has not opened a performance cycle yet.</CardDescription>
                        </CardHeader>
                    </Card>
                ) : (
                    <>
                        <Card>
                            <CardHeader className="flex flex-row items-start justify-between gap-3">
                                <div>
                                    <CardTitle className="text-base">{cycle.label}</CardTitle>
                                    <CardDescription>Your goals for this cycle.</CardDescription>
                                </div>
                                <StatusBadge status={cycle.status} />
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Goal</TableHead>
                                            <TableHead>Progress</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="w-40" />
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {query.data?.goals.map((goal) => (
                                            <TableRow key={goal.id}>
                                                <TableCell>
                                                    <div className="font-medium">{goal.title}</div>
                                                    {goal.description ? (
                                                        <div className="text-sm text-muted-foreground">
                                                            {goal.description}
                                                        </div>
                                                    ) : null}
                                                </TableCell>
                                                <TableCell>{goal.progress}%</TableCell>
                                                <TableCell>
                                                    <StatusBadge status={goal.status} />
                                                </TableCell>
                                                <TableCell>
                                                    {canEdit ? (
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={updateGoal.isPending}
                                                            onClick={() =>
                                                                updateGoal.mutate({
                                                                    goalId: goal.id,
                                                                    progress: Math.min(100, goal.progress + 10),
                                                                    status:
                                                                        goal.progress + 10 >= 100
                                                                            ? "DONE"
                                                                            : "IN_PROGRESS",
                                                                })
                                                            }
                                                        >
                                                            +10%
                                                        </Button>
                                                    ) : null}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {!query.data?.goals.length ? (
                                            <TableRow>
                                                <TableCell colSpan={4} className="text-muted-foreground">
                                                    No goals yet.
                                                </TableCell>
                                            </TableRow>
                                        ) : null}
                                    </TableBody>
                                </Table>

                                {canEdit ? (
                                    <form
                                        className="space-y-3"
                                        onSubmit={goalForm.handleSubmit(async (values) => {
                                            await createGoal.mutateAsync({
                                                cycleId: cycle.id,
                                                title: values.title,
                                                description: values.description || null,
                                            });
                                            goalForm.reset();
                                        })}
                                    >
                                        <FieldGroup>
                                            <TextField control={goalForm.control} name="title" label="New goal" />
                                            <TextField
                                                control={goalForm.control}
                                                name="description"
                                                label="Description"
                                                multiline
                                            />
                                        </FieldGroup>
                                        <Button type="submit" disabled={createGoal.isPending}>
                                            Add goal
                                        </Button>
                                    </form>
                                ) : null}
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Self-review</CardTitle>
                                <CardDescription>
                                    {query.data?.review ? (
                                        <StatusBadge status={query.data.review.status} />
                                    ) : (
                                        "Draft your reflection for this cycle."
                                    )}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {query.data?.review?.managerFeedback ? (
                                    <div className="rounded-md border p-3 text-sm">
                                        <div className="mb-1 font-medium">Manager feedback</div>
                                        <p className="whitespace-pre-wrap">{query.data.review.managerFeedback}</p>
                                    </div>
                                ) : null}
                                <form
                                    className="space-y-3"
                                    onSubmit={reviewForm.handleSubmit(async (values) => {
                                        await saveReview.mutateAsync({
                                            cycleId: cycle.id,
                                            selfReview: values.selfReview,
                                        });
                                    })}
                                >
                                    <TextField
                                        control={reviewForm.control}
                                        name="selfReview"
                                        label="Self-review"
                                        multiline
                                        disabled={!canEdit || reviewLocked}
                                    />
                                    {canEdit && !reviewLocked ? (
                                        <div className="flex gap-2">
                                            <Button type="submit" variant="outline" disabled={saveReview.isPending}>
                                                Save draft
                                            </Button>
                                            <Button
                                                type="button"
                                                disabled={submitReview.isPending}
                                                onClick={() => submitReview.mutate({ cycleId: cycle.id })}
                                            >
                                                Submit review
                                            </Button>
                                        </div>
                                    ) : null}
                                </form>
                            </CardContent>
                        </Card>
                    </>
                )}
            </div>
        </DataWrapper>
    );
}
