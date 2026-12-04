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
import { FieldGroup } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    useCreatePerformanceCycle,
    usePerformanceCycles,
    useUpdatePerformanceCycleStatus,
} from "@/features/performance/hooks/use-performance";

const formSchema = z.object({
    label: z.string().trim().min(1).max(80),
    year: z.coerce.number().int().min(2000).max(2100),
    quarter: z.coerce.number().int().min(1).max(4),
});

type FormValues = z.input<typeof formSchema>;

export function PerformanceManage() {
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(false);
    const query = usePerformanceCycles({ page, pageSize: 10 });
    const create = useCreatePerformanceCycle();
    const update = useUpdatePerformanceCycleStatus();
    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            label: "",
            year: new Date().getFullYear(),
            quarter: Math.ceil((new Date().getMonth() + 1) / 3),
        },
    });

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                        <CardTitle className="text-base">Performance cycles</CardTitle>
                        <CardDescription>Open and close quarterly goal cycles.</CardDescription>
                    </div>
                    <Button onClick={() => setOpen(true)}>Open cycle</Button>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No cycles yet"
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Label</TableHead>
                                    <TableHead>Year</TableHead>
                                    <TableHead>Quarter</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="w-32" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((cycle) => (
                                    <TableRow key={cycle.id}>
                                        <TableCell className="font-medium">{cycle.label}</TableCell>
                                        <TableCell>{cycle.year}</TableCell>
                                        <TableCell>Q{cycle.quarter}</TableCell>
                                        <TableCell>
                                            <StatusBadge status={cycle.status} />
                                        </TableCell>
                                        <TableCell>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={update.isPending}
                                                onClick={() =>
                                                    update.mutate({
                                                        cycleId: cycle.id,
                                                        status: cycle.status === "OPEN" ? "CLOSED" : "OPEN",
                                                    })
                                                }
                                            >
                                                {cycle.status === "OPEN" ? "Close" : "Reopen"}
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

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Open performance cycle</DialogTitle>
                        <DialogDescription>Employees can add goals while the cycle is open.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            await create.mutateAsync({
                                label: values.label,
                                year: Number(values.year),
                                quarter: Number(values.quarter),
                            });
                            form.reset();
                            setOpen(false);
                        })}
                    >
                        <FieldGroup>
                            <TextField control={form.control} name="label" label="Label" placeholder="2026 Q4" />
                            <TextField control={form.control} name="year" label="Year" />
                            <TextField control={form.control} name="quarter" label="Quarter (1-4)" />
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={create.isPending}>
                                Create
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
