"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { TextField } from "@/components/layout/form-fields";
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
import { PROFILE_CHANGEABLE_FIELD_LABELS, PROFILE_CHANGEABLE_FIELDS } from "@/features/profile-requests/constants";
import {
    useCancelProfileChange,
    useListMyProfileRequests,
    useSubmitProfileChange,
} from "@/features/profile-requests/hooks/use-profile-requests";
import { formatDate } from "@/lib/date";

const formSchema = z.object({
    phone: z.string().optional(),
    personalEmail: z.string().optional(),
    addressLine: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    emergencyContactName: z.string().optional(),
    emergencyContactPhone: z.string().optional(),
    emergencyContactRelation: z.string().optional(),
    note: z.string().optional(),
});

type FormValues = z.input<typeof formSchema>;

export function MyProfileRequests() {
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(false);
    const query = useListMyProfileRequests({ page, pageSize: 10 });
    const submit = useSubmitProfileChange();
    const cancel = useCancelProfileChange();
    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: Object.fromEntries([...PROFILE_CHANGEABLE_FIELDS, "note" as const].map((key) => [key, ""])),
    });

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                        <CardTitle className="text-base">Profile change requests</CardTitle>
                        <CardDescription>
                            Request updates to phone, address, and emergency contact. HR reviews before they apply.
                        </CardDescription>
                    </div>
                    <Button onClick={() => setOpen(true)}>New request</Button>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No requests yet"
                        emptyDescription="Submit a change when your personal details need updating."
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Submitted</TableHead>
                                    <TableHead>Changes</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="w-28" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((request) => (
                                    <TableRow key={request.id}>
                                        <TableCell>{formatDate(request.createdAt)}</TableCell>
                                        <TableCell>
                                            <ul className="space-y-0.5 text-sm">
                                                {request.changeLabels.map((change) => (
                                                    <li key={change.field}>
                                                        <span className="text-muted-foreground">{change.label}:</span>{" "}
                                                        {change.value || "—"}
                                                    </li>
                                                ))}
                                            </ul>
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge status={request.status} />
                                        </TableCell>
                                        <TableCell>
                                            {request.status === "PENDING" ? (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={cancel.isPending}
                                                    onClick={() => cancel.mutate(request.id)}
                                                >
                                                    Cancel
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
                                onPageChange={setPage}
                            />
                        ) : null}
                    </DataWrapper>
                </CardContent>
            </Card>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Request profile changes</DialogTitle>
                        <DialogDescription>Fill only the fields you want HR to update.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            const requestedChanges: Record<string, string | null> = {};
                            for (const field of PROFILE_CHANGEABLE_FIELDS) {
                                const value = values[field]?.trim();
                                if (value) requestedChanges[field] = value;
                            }
                            await submit.mutateAsync({
                                requestedChanges,
                                note: values.note?.trim() || null,
                            });
                            setOpen(false);
                            form.reset();
                        })}
                    >
                        <FieldGroup>
                            {PROFILE_CHANGEABLE_FIELDS.map((field) => (
                                <TextField
                                    key={field}
                                    control={form.control}
                                    name={field}
                                    label={PROFILE_CHANGEABLE_FIELD_LABELS[field]}
                                    type={field.toLowerCase().includes("email") ? "email" : "text"}
                                />
                            ))}
                            <TextField control={form.control} name="note" label="Note to HR" multiline />
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={submit.isPending}>
                                Submit
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
