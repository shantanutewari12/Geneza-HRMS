"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon, PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SwitchField, TextField } from "@/components/layout/form-fields";
import { StatusBadge } from "@/components/layout/status-badge";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import {
    useClosePeriod,
    useCreateGroup,
    useCreatePeriod,
    useGetGroups,
    useGetPeriods,
    useUpdateGroup,
} from "@/features/timesheets/hooks/use-timesheet";
import {
    createGroupSchema,
    createPeriodSchema,
    type CreateGroupInput,
    type CreatePeriodInput,
    type UpdateGroupInput,
} from "@/features/timesheets/schemas";
import { buildPeriodLabel } from "@/features/timesheets/utils/period-label";
import { formatPeriodRange } from "@/features/timesheets/utils/timesheet-format";
import type { GroupView, PeriodView } from "@/server/services/timesheets";

/** HR admin: manage open/closed periods and timesheet projects. */
export function TimesheetManage() {
    return (
        <div className="space-y-4">
            <PeriodsAdmin />
            <ProjectsAdmin />
        </div>
    );
}

function PeriodsAdmin() {
    const [page, setPage] = useState(1);
    const [creating, setCreating] = useState(false);
    const [closingId, setClosingId] = useState<string | null>(null);
    const query = useGetPeriods(page);
    const createMutation = useCreatePeriod();
    const closeMutation = useClosePeriod();
    const form = useForm<CreatePeriodInput>({
        resolver: zodResolver(createPeriodSchema),
        defaultValues: { startDate: "", endDate: "" },
    });
    const startDate = useWatch({ control: form.control, name: "startDate" }) ?? "";
    const previewLabel = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? buildPeriodLabel(startDate) : "";

    return (
        <Card>
            <CardHeader>
                <CardTitle>Periods</CardTitle>
                <CardDescription>Create open reporting windows. Closing a period stops new entries.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex justify-end">
                    <Button onClick={() => setCreating(true)}>
                        <PlusIcon /> New period
                    </Button>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={query.data?.total === 0}
                    emptyTitle="No periods yet"
                    emptyDescription="Create the first open period so employees can log time."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Label</TableHead>
                                <TableHead>Dates</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-28" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.items.map((period: PeriodView) => (
                                <TableRow key={period.id}>
                                    <TableCell className="font-medium">{period.label}</TableCell>
                                    <TableCell className="tabular-nums">
                                        {formatPeriodRange(period.startDate, period.endDate)}
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={period.status} />
                                    </TableCell>
                                    <TableCell>
                                        {period.status === "OPEN" ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setClosingId(period.id)}
                                            >
                                                Close
                                            </Button>
                                        ) : null}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    {query.data && query.data.totalPages > 1 ? (
                        <CustomPagination
                            page={query.data.page}
                            totalPages={query.data.totalPages}
                            totalItems={query.data.total}
                            pageSize={query.data.pageSize}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>

            <Dialog open={creating} onOpenChange={setCreating}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>New period</DialogTitle>
                        <DialogDescription>
                            Label is generated automatically from the start date
                            {previewLabel ? ` (${previewLabel})` : ""}.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            await createMutation.mutateAsync(values);
                            form.reset({ startDate: "", endDate: "" });
                            setCreating(false);
                        })}
                    >
                        <FieldGroup className="grid gap-4 sm:grid-cols-2">
                            <TextField control={form.control} name="startDate" label="Start date" type="date" />
                            <TextField control={form.control} name="endDate" label="End date" type="date" />
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setCreating(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={createMutation.isPending}>
                                {createMutation.isPending ? <Loader2Icon className="animate-spin" /> : null}
                                Create
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <AlertDialog open={closingId !== null} onOpenChange={(open) => !open && setClosingId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Close this period?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Employees will no longer be able to add or edit entries in this period.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep open</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                if (!closingId) return;
                                closeMutation.mutate(closingId, { onSuccess: () => setClosingId(null) });
                            }}
                        >
                            Close period
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}

function ProjectsAdmin() {
    const query = useGetGroups(false);
    const [editing, setEditing] = useState<GroupView | "new" | null>(null);
    const createMutation = useCreateGroup();
    const updateMutation = useUpdateGroup();
    const form = useForm<CreateGroupInput>({
        resolver: zodResolver(createGroupSchema),
        defaultValues: { name: "", isActive: true },
    });

    const openEdit = (project: GroupView | "new") => {
        if (project === "new") form.reset({ name: "", isActive: true });
        else form.reset({ name: project.name, isActive: project.isActive });
        setEditing(project);
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>Projects</CardTitle>
                <CardDescription>Projects employees must pick when logging daily progress.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex justify-end">
                    <Button onClick={() => openEdit("new")}>
                        <PlusIcon /> New project
                    </Button>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={query.data?.length === 0}
                    emptyTitle="No projects yet"
                    emptyDescription="Create at least one project so employees can log timesheets."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-16" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.map((project: GroupView) => (
                                <TableRow key={project.id}>
                                    <TableCell className="font-medium">{project.name}</TableCell>
                                    <TableCell>
                                        <StatusBadge status={project.isActive ? "ACTIVE" : "INACTIVE"} />
                                    </TableCell>
                                    <TableCell>
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            aria-label="Edit project"
                                            onClick={() => openEdit(project)}
                                        >
                                            <PencilIcon />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </DataWrapper>
            </CardContent>

            <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editing === "new" ? "New project" : "Edit project"}</DialogTitle>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            if (editing === "new") await createMutation.mutateAsync(values);
                            else if (editing) {
                                const input: UpdateGroupInput = {
                                    groupId: editing.id,
                                    name: values.name,
                                    isActive: values.isActive ?? true,
                                };
                                await updateMutation.mutateAsync(input);
                            }
                            setEditing(null);
                        })}
                    >
                        <FieldGroup className="grid gap-4">
                            <TextField control={form.control} name="name" label="Name" />
                            <SwitchField control={form.control} name="isActive" label="Active" />
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                                {createMutation.isPending || updateMutation.isPending ? (
                                    <Loader2Icon className="animate-spin" />
                                ) : null}
                                Save
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
