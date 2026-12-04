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
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ALLOWED_AI_POLICY_CONTENT_TYPES } from "@/features/ai-assistant/constants";
import {
    useAiDocuments,
    useArchiveAiDocument,
    useDeleteAiDocument,
    useReindexAiDocument,
    useUploadAiDocument,
} from "@/features/ai-assistant/hooks/use-ai-assistant";
import { fileToBase64 } from "@/features/id-card/hooks/use-id-card";
import { formatDate } from "@/lib/date";

const uploadSchema = z.object({
    title: z.string().trim().min(1).max(160),
    description: z.string().optional(),
});

type UploadValues = z.input<typeof uploadSchema>;

function detectContentType(file: File): (typeof ALLOWED_AI_POLICY_CONTENT_TYPES)[number] | null {
    const mime = file.type.toLowerCase();
    if ((ALLOWED_AI_POLICY_CONTENT_TYPES as readonly string[]).includes(mime)) {
        return mime as (typeof ALLOWED_AI_POLICY_CONTENT_TYPES)[number];
    }
    const name = file.name.toLowerCase();
    if (name.endsWith(".pdf")) return "application/pdf";
    if (name.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (name.endsWith(".txt")) return "text/plain";
    return null;
}

export function AiDocumentsManage() {
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const query = useAiDocuments({ page, pageSize: 10 });
    const upload = useUploadAiDocument();
    const reindex = useReindexAiDocument();
    const archive = useArchiveAiDocument();
    const remove = useDeleteAiDocument();
    const form = useForm<UploadValues>({
        resolver: zodResolver(uploadSchema),
        defaultValues: { title: "", description: "" },
    });

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                        <CardTitle className="text-base">HR policy library</CardTitle>
                        <CardDescription>
                            Upload general HR policies (PDF, DOCX, TXT). Payslips and private employee files must not be
                            indexed here.
                        </CardDescription>
                    </div>
                    <Button onClick={() => setOpen(true)}>Upload policy</Button>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No policy documents"
                        emptyDescription="Upload leave, holiday, or handbook snippets for the AI assistant."
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Title</TableHead>
                                    <TableHead>File</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Chunks</TableHead>
                                    <TableHead>Updated</TableHead>
                                    <TableHead className="w-56" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((doc) => (
                                    <TableRow key={doc.id}>
                                        <TableCell className="font-medium">
                                            <div>{doc.title}</div>
                                            {doc.errorMessage ? (
                                                <p className="text-xs text-destructive">{doc.errorMessage}</p>
                                            ) : null}
                                        </TableCell>
                                        <TableCell className="text-sm text-muted-foreground">{doc.fileName}</TableCell>
                                        <TableCell>
                                            <StatusBadge status={doc.status} />
                                        </TableCell>
                                        <TableCell className="tabular-nums">{doc.chunkCount}</TableCell>
                                        <TableCell>{formatDate(doc.updatedAt)}</TableCell>
                                        <TableCell className="space-x-1">
                                            {doc.status !== "ARCHIVED" ? (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={reindex.isPending}
                                                    onClick={() => reindex.mutate(doc.id)}
                                                >
                                                    Reindex
                                                </Button>
                                            ) : null}
                                            {doc.status !== "ARCHIVED" ? (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={archive.isPending}
                                                    onClick={() => archive.mutate(doc.id)}
                                                >
                                                    Archive
                                                </Button>
                                            ) : null}
                                            <Button
                                                size="sm"
                                                variant="destructive"
                                                disabled={remove.isPending}
                                                onClick={() => {
                                                    if (window.confirm(`Delete “${doc.title}”?`)) remove.mutate(doc.id);
                                                }}
                                            >
                                                Delete
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        {query.data && query.data.totalPages > 1 ? (
                            <div className="mt-4">
                                <CustomPagination
                                    page={page}
                                    totalPages={query.data.totalPages}
                                    totalItems={query.data.total}
                                    pageSize={query.data.pageSize}
                                    onPageChange={setPage}
                                />
                            </div>
                        ) : null}
                    </DataWrapper>
                </CardContent>
            </Card>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Upload policy document</DialogTitle>
                        <DialogDescription>
                            Only general HR policies. Text is extracted, chunked, and embedded for the assistant.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-3"
                        onSubmit={form.handleSubmit(async (values) => {
                            if (!file) return;
                            const contentType = detectContentType(file);
                            if (!contentType) {
                                form.setError("title", { message: "Use a PDF, DOCX, or TXT file." });
                                return;
                            }
                            const fileBase64 = await fileToBase64(file);
                            await upload.mutateAsync({
                                title: values.title,
                                description: values.description || null,
                                fileName: file.name,
                                contentType,
                                fileBase64,
                            });
                            setOpen(false);
                            setFile(null);
                            form.reset({ title: "", description: "" });
                        })}
                    >
                        <TextField control={form.control} name="title" label="Title" />
                        <TextField control={form.control} name="description" label="Description" multiline />
                        <Field>
                            <FieldLabel htmlFor="ai-policy-file">File</FieldLabel>
                            <Input
                                id="ai-policy-file"
                                type="file"
                                accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                            />
                        </Field>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={!file || upload.isPending}>
                                Upload & index
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
