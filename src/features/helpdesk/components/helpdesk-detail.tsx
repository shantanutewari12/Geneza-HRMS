"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SelectField, TextField } from "@/components/layout/form-fields";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { HELPDESK_CATEGORY_LABELS, HELPDESK_STATUSES, HELPDESK_STATUS_LABELS } from "@/features/helpdesk/constants";
import {
    useAddHelpdeskComment,
    useAssignHelpdeskTicket,
    useHelpdeskTicket,
    useUpdateHelpdeskTicketStatus,
} from "@/features/helpdesk/hooks/use-helpdesk";
import { formatDateTime } from "@/lib/date";

const commentSchema = z.object({
    body: z.string().trim().min(1).max(5000),
});

type CommentValues = z.input<typeof commentSchema>;

const statusSchema = z.object({
    status: z.enum(HELPDESK_STATUSES),
    resolutionNote: z.string().optional(),
});

type StatusValues = z.input<typeof statusSchema>;

export function HelpdeskDetail({ ticketId }: { ticketId: string }) {
    const query = useHelpdeskTicket(ticketId);
    const addComment = useAddHelpdeskComment();
    const updateStatus = useUpdateHelpdeskTicketStatus();
    const assign = useAssignHelpdeskTicket();
    const [internal, setInternal] = useState(false);
    const commentForm = useForm<CommentValues>({
        resolver: zodResolver(commentSchema),
        defaultValues: { body: "" },
    });
    const statusForm = useForm<StatusValues>({
        resolver: zodResolver(statusSchema),
        defaultValues: { status: "IN_PROGRESS", resolutionNote: "" },
    });

    return (
        <DataWrapper
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            isEmpty={!query.data}
            emptyTitle="Ticket not found"
            onRetry={() => void query.refetch()}
        >
            {query.data ? (
                <div className="space-y-4">
                    <Card>
                        <CardHeader>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <CardTitle className="text-base">{query.data.ticket.title}</CardTitle>
                                    <CardDescription>
                                        {HELPDESK_CATEGORY_LABELS[query.data.ticket.category]} ·{" "}
                                        {query.data.ticket.requesterName}
                                    </CardDescription>
                                </div>
                                <div className="flex gap-2">
                                    <StatusBadge status={query.data.ticket.priority} />
                                    <StatusBadge status={query.data.ticket.status} />
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3 text-sm">
                            <p className="whitespace-pre-wrap">{query.data.ticket.description}</p>
                            <p className="text-muted-foreground">
                                Opened {formatDateTime(query.data.ticket.createdAt)}
                                {query.data.ticket.assigneeName
                                    ? ` · Assigned to ${query.data.ticket.assigneeName}`
                                    : ""}
                            </p>
                            {query.data.ticket.resolutionNote ? (
                                <p>
                                    <span className="font-medium">Resolution: </span>
                                    {query.data.ticket.resolutionNote}
                                </p>
                            ) : null}
                        </CardContent>
                    </Card>

                    {query.data.canManage ? (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Staff actions</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <Button
                                    variant="outline"
                                    disabled={assign.isPending}
                                    onClick={() =>
                                        assign.mutate(
                                            query.data.ticket.assigneeUserId
                                                ? { ticketId, assigneeUserId: null }
                                                : { ticketId, assignToSelf: true },
                                        )
                                    }
                                >
                                    {query.data.ticket.assigneeUserId ? "Clear assignee" : "Assign to me"}
                                </Button>
                                <form
                                    className="space-y-3"
                                    onSubmit={statusForm.handleSubmit(async (values) => {
                                        await updateStatus.mutateAsync({
                                            ticketId,
                                            status: values.status,
                                            resolutionNote: values.resolutionNote || null,
                                        });
                                    })}
                                >
                                    <SelectField
                                        control={statusForm.control}
                                        name="status"
                                        label="Status"
                                        options={HELPDESK_STATUSES.map((value) => ({
                                            value,
                                            label: HELPDESK_STATUS_LABELS[value],
                                        }))}
                                    />
                                    <TextField
                                        control={statusForm.control}
                                        name="resolutionNote"
                                        label="Resolution note"
                                        multiline
                                    />
                                    <Button type="submit" disabled={updateStatus.isPending}>
                                        Update status
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>
                    ) : null}

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Conversation</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <ul className="space-y-3">
                                {query.data.comments.map((comment) => (
                                    <li key={comment.id} className="rounded-md border p-3 text-sm">
                                        <div className="mb-1 flex flex-wrap items-center gap-2 text-muted-foreground">
                                            <span className="font-medium text-foreground">
                                                {comment.authorName ?? "User"}
                                            </span>
                                            <span>{formatDateTime(comment.createdAt)}</span>
                                            {comment.isInternal ? <StatusBadge status="INTERNAL" /> : null}
                                        </div>
                                        <p className="whitespace-pre-wrap">{comment.body}</p>
                                    </li>
                                ))}
                                {!query.data.comments.length ? (
                                    <li className="text-sm text-muted-foreground">No comments yet.</li>
                                ) : null}
                            </ul>
                            <form
                                className="space-y-3"
                                onSubmit={commentForm.handleSubmit(async (values) => {
                                    await addComment.mutateAsync({
                                        ticketId,
                                        body: values.body,
                                        isInternal: query.data.canManage ? internal : false,
                                    });
                                    commentForm.reset();
                                    setInternal(false);
                                })}
                            >
                                <TextField control={commentForm.control} name="body" label="Add a comment" multiline />
                                {query.data.canManage ? (
                                    <Field orientation="horizontal">
                                        <Checkbox
                                            checked={internal}
                                            onCheckedChange={(value) => setInternal(value === true)}
                                            id="internal-note"
                                        />
                                        <FieldLabel htmlFor="internal-note">Internal note (staff only)</FieldLabel>
                                    </Field>
                                ) : null}
                                <Button type="submit" disabled={addComment.isPending}>
                                    Post comment
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                </div>
            ) : null}
        </DataWrapper>
    );
}
