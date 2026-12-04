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
import {
    HELPDESK_CATEGORIES,
    HELPDESK_CATEGORY_LABELS,
    HELPDESK_PRIORITIES,
    HELPDESK_PRIORITY_LABELS,
} from "@/features/helpdesk/constants";
import {
    useCancelHelpdeskTicket,
    useCreateHelpdeskTicket,
    useMyHelpdeskTickets,
} from "@/features/helpdesk/hooks/use-helpdesk";
import { formatDate } from "@/lib/date";

const formSchema = z.object({
    category: z.enum(HELPDESK_CATEGORIES),
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().min(1).max(10_000),
    priority: z.enum(HELPDESK_PRIORITIES),
});

type FormValues = z.input<typeof formSchema>;

export function MyHelpdesk() {
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(false);
    const query = useMyHelpdeskTickets({ page, pageSize: 10 });
    const create = useCreateHelpdeskTicket();
    const cancel = useCancelHelpdeskTicket();
    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: { category: "IT", title: "", description: "", priority: "MEDIUM" },
    });

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                        <CardTitle className="text-base">My tickets</CardTitle>
                        <CardDescription>Raise IT, HR, or admin requests and track progress.</CardDescription>
                    </div>
                    <Button onClick={() => setOpen(true)}>New ticket</Button>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No tickets yet"
                        emptyDescription="Create a ticket when you need help from IT, HR, or Admin."
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Title</TableHead>
                                    <TableHead>Category</TableHead>
                                    <TableHead>Priority</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Opened</TableHead>
                                    <TableHead className="w-28" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((ticket) => (
                                    <TableRow key={ticket.id}>
                                        <TableCell className="font-medium">
                                            <Link href={`/helpdesk/${ticket.id}`} className="hover:underline">
                                                {ticket.title}
                                            </Link>
                                        </TableCell>
                                        <TableCell>{HELPDESK_CATEGORY_LABELS[ticket.category]}</TableCell>
                                        <TableCell>
                                            <StatusBadge status={ticket.priority} />
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge status={ticket.status} />
                                        </TableCell>
                                        <TableCell>{formatDate(ticket.createdAt)}</TableCell>
                                        <TableCell>
                                            {ticket.status === "OPEN" ? (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={cancel.isPending}
                                                    onClick={() => cancel.mutate(ticket.id)}
                                                >
                                                    Cancel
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

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>New helpdesk ticket</DialogTitle>
                        <DialogDescription>Describe the issue so the right team can help.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            await create.mutateAsync(values);
                            form.reset();
                            setOpen(false);
                        })}
                    >
                        <FieldGroup>
                            <SelectField
                                control={form.control}
                                name="category"
                                label="Category"
                                options={HELPDESK_CATEGORIES.map((value) => ({
                                    value,
                                    label: HELPDESK_CATEGORY_LABELS[value],
                                }))}
                            />
                            <SelectField
                                control={form.control}
                                name="priority"
                                label="Priority"
                                options={HELPDESK_PRIORITIES.map((value) => ({
                                    value,
                                    label: HELPDESK_PRIORITY_LABELS[value],
                                }))}
                            />
                            <TextField control={form.control} name="title" label="Title" />
                            <TextField control={form.control} name="description" label="Description" multiline />
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={create.isPending}>
                                Create ticket
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
