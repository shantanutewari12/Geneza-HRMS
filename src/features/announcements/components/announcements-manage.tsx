"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SelectField, TextField } from "@/components/layout/form-fields";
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
import { ANNOUNCEMENT_SCOPES, ANNOUNCEMENT_SCOPE_LABELS } from "@/features/announcements/constants";
import {
    useCreateAnnouncement,
    useListAnnouncements,
    useUpdateAnnouncement,
} from "@/features/announcements/hooks/use-announcements";
import { useGetDepartments } from "@/features/organization/hooks/use-organization";
import { formatDate } from "@/lib/date";

const formSchema = z.object({
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(10_000),
    scope: z.enum(ANNOUNCEMENT_SCOPES),
    departmentId: z.string().optional(),
});

type FormValues = z.input<typeof formSchema>;

export function AnnouncementsManage() {
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(false);
    const query = useListAnnouncements({ page, pageSize: 10, includeInactive: true });
    const create = useCreateAnnouncement();
    const update = useUpdateAnnouncement();
    const departments = useGetDepartments();
    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: { title: "", body: "", scope: "COMPANY", departmentId: "" },
    });
    const scope = useWatch({ control: form.control, name: "scope" });

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                        <CardTitle className="text-base">Manage announcements</CardTitle>
                        <CardDescription>Publish company-wide or department notices.</CardDescription>
                    </div>
                    <Button onClick={() => setOpen(true)}>New announcement</Button>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No announcements yet"
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Title</TableHead>
                                    <TableHead>Scope</TableHead>
                                    <TableHead>Published</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="w-32" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((item) => (
                                    <TableRow key={item.id}>
                                        <TableCell className="font-medium">{item.title}</TableCell>
                                        <TableCell>
                                            {item.scopeLabel}
                                            {item.departmentName ? ` · ${item.departmentName}` : ""}
                                        </TableCell>
                                        <TableCell>{formatDate(item.publishedAt)}</TableCell>
                                        <TableCell>{item.isActive ? "Active" : "Inactive"}</TableCell>
                                        <TableCell>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={update.isPending}
                                                onClick={() =>
                                                    update.mutate({
                                                        announcementId: item.id,
                                                        isActive: !item.isActive,
                                                    })
                                                }
                                            >
                                                {item.isActive ? "Deactivate" : "Activate"}
                                            </Button>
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
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>New announcement</DialogTitle>
                        <DialogDescription>Visible to matching employees immediately.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            await create.mutateAsync({
                                title: values.title,
                                body: values.body,
                                scope: values.scope,
                                departmentId: values.scope === "DEPARTMENT" ? values.departmentId || null : null,
                            });
                            setOpen(false);
                            form.reset({ title: "", body: "", scope: "COMPANY", departmentId: "" });
                        })}
                    >
                        <FieldGroup>
                            <TextField control={form.control} name="title" label="Title" />
                            <TextField control={form.control} name="body" label="Body" multiline />
                            <SelectField
                                control={form.control}
                                name="scope"
                                label="Scope"
                                options={ANNOUNCEMENT_SCOPES.map((value) => ({
                                    value,
                                    label: ANNOUNCEMENT_SCOPE_LABELS[value],
                                }))}
                            />
                            {scope === "DEPARTMENT" ? (
                                <SelectField
                                    control={form.control}
                                    name="departmentId"
                                    label="Department"
                                    options={(departments.data ?? []).map((department) => ({
                                        value: department.id,
                                        label: department.name,
                                    }))}
                                />
                            ) : null}
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={create.isPending}>
                                Publish
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
