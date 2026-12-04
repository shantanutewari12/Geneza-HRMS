"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { DownloadIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS } from "@/features/documents/constants";
import { useDeleteDocument, useListDocuments, useUploadDocument } from "@/features/documents/hooks/use-documents";
import { useGetEmployeeOptions } from "@/features/employees/hooks/use-employees";
import { fileToBase64 } from "@/features/id-card/hooks/use-id-card";
import { formatDate } from "@/lib/date";

const uploadFormSchema = z.object({
    employeeId: z.string().uuid().optional(),
    category: z.enum(DOCUMENT_CATEGORIES),
    title: z.string().trim().min(1).max(120),
    notes: z.string().trim().max(1000).optional(),
});

type UploadFormValues = z.input<typeof uploadFormSchema>;

type DocumentsPageProps = {
    canManage: boolean;
    defaultEmployeeId?: string;
};

export function DocumentsPage({ canManage, defaultEmployeeId }: DocumentsPageProps) {
    const [page, setPage] = useState(1);
    const [employeeId, setEmployeeId] = useState(defaultEmployeeId ?? "");
    const [open, setOpen] = useState(false);
    const query = useListDocuments({
        page,
        pageSize: 10,
        employeeId: canManage ? employeeId || undefined : undefined,
        enabled: !canManage || Boolean(employeeId),
    });
    const upload = useUploadDocument();
    const remove = useDeleteDocument();
    const employees = useGetEmployeeOptions(canManage);
    const form = useForm<UploadFormValues>({
        resolver: zodResolver(uploadFormSchema),
        defaultValues: {
            employeeId: defaultEmployeeId,
            category: "OTHER",
            title: "",
            notes: "",
        },
    });
    const [file, setFile] = useState<File | null>(null);

    const employeeOptions = useMemo(
        () =>
            (employees.data ?? []).map((employee) => ({
                value: employee.id,
                label: `${employee.name} (${employee.employeeCode})`,
            })),
        [employees.data],
    );

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Documents</CardTitle>
                    <CardDescription>
                        {canManage
                            ? "Upload and manage employee documents."
                            : "Your uploaded documents. HR can also add files for you."}
                    </CardDescription>
                    <div className="flex flex-wrap items-end gap-3 pt-2">
                        {canManage ? (
                            <div className="min-w-[16rem] flex-1">
                                <label className="mb-1 block text-xs text-muted-foreground">Employee</label>
                                <select
                                    className="flex h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                                    value={employeeId}
                                    onChange={(event) => {
                                        setEmployeeId(event.target.value);
                                        setPage(1);
                                    }}
                                >
                                    <option value="">Select employee</option>
                                    {employeeOptions.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : null}
                        <Button onClick={() => setOpen(true)} disabled={canManage && !employeeId}>
                            <UploadIcon /> Upload
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No documents yet"
                        emptyDescription="Upload a PDF or image to get started."
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Title</TableHead>
                                    <TableHead>Category</TableHead>
                                    <TableHead>File</TableHead>
                                    <TableHead>Uploaded</TableHead>
                                    <TableHead className="w-28" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((doc) => (
                                    <TableRow key={doc.id}>
                                        <TableCell className="font-medium">{doc.title}</TableCell>
                                        <TableCell>{doc.categoryLabel}</TableCell>
                                        <TableCell className="text-muted-foreground">{doc.fileName}</TableCell>
                                        <TableCell>{formatDate(doc.createdAt)}</TableCell>
                                        <TableCell>
                                            <div className="flex justify-end gap-1">
                                                <Button
                                                    size="icon-sm"
                                                    variant="ghost"
                                                    nativeButton={false}
                                                    render={<a href={`/api/documents/${doc.id}/download`} />}
                                                >
                                                    <DownloadIcon />
                                                </Button>
                                                {canManage ? (
                                                    <Button
                                                        size="icon-sm"
                                                        variant="ghost"
                                                        disabled={remove.isPending}
                                                        onClick={() => remove.mutate(doc.id)}
                                                    >
                                                        <Trash2Icon />
                                                    </Button>
                                                ) : null}
                                            </div>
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
                        <DialogTitle>Upload document</DialogTitle>
                        <DialogDescription>PDF, JPEG or PNG up to 5 MB.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            if (!file) {
                                form.setError("root", { message: "Choose a file." });
                                return;
                            }
                            const fileBase64 = await fileToBase64(file);
                            await upload.mutateAsync({
                                employeeId: canManage ? employeeId || values.employeeId : undefined,
                                category: values.category,
                                title: values.title,
                                notes: values.notes || null,
                                fileName: file.name,
                                contentType:
                                    file.type === "application/pdf"
                                        ? "application/pdf"
                                        : file.type === "image/png"
                                          ? "image/png"
                                          : "image/jpeg",
                                fileBase64,
                            });
                            setOpen(false);
                            setFile(null);
                            form.reset({
                                employeeId: employeeId || defaultEmployeeId,
                                category: "OTHER",
                                title: "",
                                notes: "",
                            });
                        })}
                    >
                        <FieldGroup>
                            <TextField control={form.control} name="title" label="Title" />
                            <SelectField
                                control={form.control}
                                name="category"
                                label="Category"
                                options={DOCUMENT_CATEGORIES.map((category) => ({
                                    value: category,
                                    label: DOCUMENT_CATEGORY_LABELS[category],
                                }))}
                            />
                            <Field>
                                <FieldLabel>File</FieldLabel>
                                <Input
                                    type="file"
                                    accept="application/pdf,image/jpeg,image/png"
                                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                                />
                                {form.formState.errors.root ? (
                                    <FieldError>{form.formState.errors.root.message}</FieldError>
                                ) : null}
                            </Field>
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={upload.isPending}>
                                Upload
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
