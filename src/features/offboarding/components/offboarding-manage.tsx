"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SelectField, TextField } from "@/components/layout/form-fields";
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
import { FieldGroup } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useGetEmployeeOptions } from "@/features/employees/hooks/use-employees";
import {
    useCancelOffboarding,
    useCompleteOffboarding,
    useInitiateOffboarding,
    useOffboardingCase,
    useOffboardingCases,
    useToggleOffboardingTask,
} from "@/features/offboarding/hooks/use-offboarding";
import { formatDate } from "@/lib/date";

const initiateSchema = z.object({
    employeeId: z.string().uuid(),
    lastWorkingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().optional(),
});

type InitiateValues = z.input<typeof initiateSchema>;

export function OffboardingManage() {
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(false);
    const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
    const query = useOffboardingCases({ page, pageSize: 10 });
    const detail = useOffboardingCase(selectedCaseId ?? "");
    const initiate = useInitiateOffboarding();
    const toggle = useToggleOffboardingTask();
    const complete = useCompleteOffboarding();
    const cancel = useCancelOffboarding();
    const employees = useGetEmployeeOptions();
    const form = useForm<InitiateValues>({
        resolver: zodResolver(initiateSchema),
        defaultValues: { employeeId: "", lastWorkingDate: "", reason: "" },
    });

    const employeeOptions =
        employees.data?.map((employee) => ({
            value: employee.id,
            label: `${employee.name} (${employee.employeeCode})`,
        })) ?? [];

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                        <CardTitle className="text-base">Offboarding cases</CardTitle>
                        <CardDescription>
                            Start exit checklists and mark employees exited when complete.
                        </CardDescription>
                    </div>
                    <Button onClick={() => setOpen(true)}>Start offboarding</Button>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No offboarding cases"
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Employee</TableHead>
                                    <TableHead>Last day</TableHead>
                                    <TableHead>Progress</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="w-28" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((item) => (
                                    <TableRow key={item.id}>
                                        <TableCell className="font-medium">
                                            {item.employeeName} ({item.employeeCode})
                                        </TableCell>
                                        <TableCell>{formatDate(item.lastWorkingDate)}</TableCell>
                                        <TableCell>
                                            {item.doneTasks}/{item.totalTasks}
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge status={item.status} />
                                        </TableCell>
                                        <TableCell>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setSelectedCaseId(item.id)}
                                            >
                                                Open
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        <CustomPagination page={page} totalPages={query.data?.totalPages ?? 1} onPageChange={setPage} />
                    </DataWrapper>
                </CardContent>
            </Card>

            {selectedCaseId && detail.data ? (
                <Card>
                    <CardHeader className="flex flex-row items-start justify-between gap-3">
                        <div>
                            <CardTitle className="text-base">{detail.data.case.employeeName} · checklist</CardTitle>
                            <CardDescription>
                                Last working day {formatDate(detail.data.case.lastWorkingDate)}
                                {detail.data.case.openAssetAssignments > 0 ? (
                                    <>
                                        {" "}
                                        ·{" "}
                                        <Button
                                            variant="link"
                                            className="h-auto p-0"
                                            nativeButton={false}
                                            render={<Link href="/assets/manage" />}
                                        >
                                            {detail.data.case.openAssetAssignments} open asset assignment(s)
                                        </Button>
                                    </>
                                ) : null}
                            </CardDescription>
                        </div>
                        <StatusBadge status={detail.data.case.status} />
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <ul className="space-y-2">
                            {detail.data.tasks.map((task) => (
                                <li
                                    key={task.id}
                                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                                >
                                    <span>{task.title}</span>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={detail.data.case.status !== "IN_PROGRESS" || toggle.isPending}
                                        onClick={() => toggle.mutate({ taskId: task.id, isDone: !task.isDone })}
                                    >
                                        {task.isDone ? "Undo" : "Done"}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                        {detail.data.case.status === "IN_PROGRESS" ? (
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    disabled={complete.isPending}
                                    onClick={() => complete.mutate({ caseId: selectedCaseId, force: false })}
                                >
                                    Complete & exit
                                </Button>
                                <Button
                                    variant="outline"
                                    disabled={complete.isPending}
                                    onClick={() => complete.mutate({ caseId: selectedCaseId, force: true })}
                                >
                                    Force complete
                                </Button>
                                <Button
                                    variant="ghost"
                                    disabled={cancel.isPending}
                                    onClick={() => cancel.mutate(selectedCaseId)}
                                >
                                    Cancel case
                                </Button>
                            </div>
                        ) : null}
                    </CardContent>
                </Card>
            ) : null}

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Start offboarding</DialogTitle>
                        <DialogDescription>
                            Creates the standard exit checklist for an active or on-notice employee.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            const result = await initiate.mutateAsync({
                                employeeId: values.employeeId,
                                lastWorkingDate: values.lastWorkingDate,
                                reason: values.reason || null,
                            });
                            form.reset();
                            setOpen(false);
                            setSelectedCaseId(result.case.id);
                        })}
                    >
                        <FieldGroup>
                            <SelectField
                                control={form.control}
                                name="employeeId"
                                label="Employee"
                                options={employeeOptions}
                            />
                            <TextField
                                control={form.control}
                                name="lastWorkingDate"
                                label="Last working date"
                                type="date"
                            />
                            <TextField control={form.control} name="reason" label="Reason" multiline />
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={initiate.isPending}>
                                Start
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
