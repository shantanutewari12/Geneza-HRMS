"use client";

import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useMyOffboarding } from "@/features/offboarding/hooks/use-offboarding";
import { formatDate } from "@/lib/date";

export function MyOffboarding() {
    const query = useMyOffboarding();

    return (
        <DataWrapper
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            isEmpty={!query.data?.case}
            emptyTitle="No offboarding in progress"
            emptyDescription="If HR starts an exit checklist for you, progress will appear here."
            onRetry={() => void query.refetch()}
        >
            {query.data?.case ? (
                <Card>
                    <CardHeader className="flex flex-row items-start justify-between gap-3">
                        <div>
                            <CardTitle className="text-base">Your offboarding checklist</CardTitle>
                            <CardDescription>
                                Last working day {formatDate(query.data.case.lastWorkingDate)}
                            </CardDescription>
                        </div>
                        <StatusBadge status={query.data.case.status} />
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-2">
                            {query.data.tasks.map((task) => (
                                <li
                                    key={task.id}
                                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                                >
                                    <span>{task.title}</span>
                                    <StatusBadge status={task.isDone ? "DONE" : "PENDING"} />
                                </li>
                            ))}
                        </ul>
                        <p className="mt-3 text-sm text-muted-foreground">
                            {query.data.case.doneTasks} of {query.data.case.totalTasks} complete
                        </p>
                    </CardContent>
                </Card>
            ) : null}
        </DataWrapper>
    );
}
