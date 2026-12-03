"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon, PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { NumberField, SelectField, SwitchField, TextField } from "@/components/layout/form-fields";
import { StatusBadge } from "@/components/layout/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { GENDER_LABELS, GENDERS } from "@/features/employees/constants";
import { useCreateLeaveType, useGetLeaveTypes, useUpdateLeaveType } from "@/features/leave/hooks/use-leave";
import { createLeaveTypeSchema, type CreateLeaveTypeInput } from "@/features/leave/schemas";
import { formatDays } from "@/features/leave/utils/leave-format";
import type { LeaveTypeView } from "@/server/services/leave";

const BLANK: CreateLeaveTypeInput = {
    code: "",
    name: "",
    description: "",
    annualDays: 12,
    carryForwardMax: 0,
    isPaid: true,
    allowHalfDay: true,
    countNonWorkingDays: false,
    minNoticeDays: 0,
    maxPastDays: 0,
    maxConsecutiveDays: null,
    applicableGender: null,
    isActive: true,
};

/** The company's leave types and their rules. HR creates and edits them here. */
export function LeaveTypesAdmin() {
    const query = useGetLeaveTypes();
    const [editing, setEditing] = useState<LeaveTypeView | "new" | null>(null);
    const data = query.data;

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-muted-foreground">
                        Each type sets its own yearly allowance, notice, back-dating and carry-forward rules.
                    </p>
                    <Button onClick={() => setEditing("new")}>
                        <PlusIcon /> New leave type
                    </Button>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={data?.length === 0}
                    emptyTitle="No leave types yet"
                    emptyDescription="Create the first leave type so employees can start applying."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Leave type</TableHead>
                                <TableHead>Allowance</TableHead>
                                <TableHead className="hidden md:table-cell">Rules</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-16" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data?.map((type) => (
                                <TableRow key={type.id}>
                                    <TableCell className="whitespace-normal">
                                        <p className="font-medium">
                                            {type.name} <span className="text-muted-foreground">({type.code})</span>
                                        </p>
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            <Badge variant="outline">{type.isPaid ? "Paid" : "Unpaid"}</Badge>
                                            {type.applicableGender ? (
                                                <Badge variant="outline">
                                                    {GENDER_LABELS[type.applicableGender]} only
                                                </Badge>
                                            ) : null}
                                        </div>
                                    </TableCell>
                                    <TableCell className="tabular-nums">
                                        {type.annualDays === null
                                            ? "No limit"
                                            : `${formatDays(type.annualDays)} a year`}
                                        {type.carryForwardMax > 0 ? (
                                            <p className="text-xs text-muted-foreground">
                                                Carry forward up to {type.carryForwardMax}
                                            </p>
                                        ) : null}
                                    </TableCell>
                                    <TableCell className="hidden text-xs whitespace-normal text-muted-foreground md:table-cell">
                                        <ul className="space-y-0.5">
                                            <li>{type.allowHalfDay ? "Half days allowed" : "Full days only"}</li>
                                            <li>
                                                {type.minNoticeDays > 0
                                                    ? `${formatDays(type.minNoticeDays)} notice`
                                                    : "No notice needed"}
                                                {type.maxPastDays > 0
                                                    ? ` · back-date up to ${formatDays(type.maxPastDays)}`
                                                    : " · no back-dating"}
                                            </li>
                                            {type.maxConsecutiveDays !== null ? (
                                                <li>At most {formatDays(type.maxConsecutiveDays)} at a time</li>
                                            ) : null}
                                            {type.countNonWorkingDays ? <li>Counts weekends and holidays</li> : null}
                                        </ul>
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={type.isActive ? "ACTIVE" : "INACTIVE"} />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            size="icon-sm"
                                            variant="outline"
                                            aria-label={`Edit ${type.name}`}
                                            title="Edit"
                                            onClick={() => setEditing(type)}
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

            <Dialog open={editing !== null} onOpenChange={(next) => !next && setEditing(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                    {editing ? (
                        <LeaveTypeForm
                            key={editing === "new" ? "new" : editing.id}
                            type={editing === "new" ? null : editing}
                            onClose={() => setEditing(null)}
                        />
                    ) : null}
                </DialogContent>
            </Dialog>
        </Card>
    );
}

function LeaveTypeForm({ type, onClose }: { type: LeaveTypeView | null; onClose: () => void }) {
    const create = useCreateLeaveType();
    const update = useUpdateLeaveType();
    const pending = create.isPending || update.isPending;
    const form = useForm<CreateLeaveTypeInput>({
        resolver: zodResolver(createLeaveTypeSchema),
        defaultValues: type
            ? {
                  code: type.code,
                  name: type.name,
                  description: type.description ?? "",
                  annualDays: type.annualDays,
                  carryForwardMax: type.carryForwardMax,
                  isPaid: type.isPaid,
                  allowHalfDay: type.allowHalfDay,
                  countNonWorkingDays: type.countNonWorkingDays,
                  minNoticeDays: type.minNoticeDays,
                  maxPastDays: type.maxPastDays,
                  maxConsecutiveDays: type.maxConsecutiveDays,
                  applicableGender: type.applicableGender,
                  isActive: type.isActive,
              }
            : BLANK,
    });

    function onSubmit(values: CreateLeaveTypeInput) {
        if (type) {
            const { code: _code, ...rules } = values;
            update.mutate({ ...rules, leaveTypeId: type.id }, { onSuccess: onClose });
        } else {
            create.mutate(values, { onSuccess: onClose });
        }
    }

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
            <DialogHeader>
                <DialogTitle>{type ? `Edit ${type.name}` : "New leave type"}</DialogTitle>
                <DialogDescription>
                    Changes apply to new requests. Balances already set for this year do not change.
                </DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-4">
                <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
                    <TextField
                        control={form.control}
                        name="code"
                        label="Code"
                        placeholder="CL"
                        disabled={type !== null}
                    />
                    <TextField control={form.control} name="name" label="Name" placeholder="Casual leave" />
                </div>
                <TextField control={form.control} name="description" label="Description (optional)" multiline />
                <div className="grid gap-4 sm:grid-cols-2">
                    <NumberField
                        control={form.control}
                        name="annualDays"
                        label="Days a year"
                        description="Leave empty for no limit, like unpaid leave."
                        step={0.5}
                        min={0}
                    />
                    <NumberField
                        control={form.control}
                        name="carryForwardMax"
                        label="Carry forward up to"
                        description="Days that move into next year."
                        step={0.5}
                        min={0}
                    />
                    <NumberField
                        control={form.control}
                        name="minNoticeDays"
                        label="Notice (days)"
                        description="How far ahead it must be applied."
                        min={0}
                    />
                    <NumberField
                        control={form.control}
                        name="maxPastDays"
                        label="Back-dating (days)"
                        description="How far back it can be applied."
                        min={0}
                    />
                    <NumberField
                        control={form.control}
                        name="maxConsecutiveDays"
                        label="Longest request (days)"
                        description="Leave empty for no limit."
                        min={1}
                    />
                    <SelectField
                        control={form.control}
                        name="applicableGender"
                        label="Available to"
                        options={GENDERS.map((value) => ({ value, label: GENDER_LABELS[value] }))}
                        noneLabel="Everyone"
                    />
                </div>
                <div className="space-y-3 rounded-xl border p-3">
                    <SwitchField control={form.control} name="isPaid" label="Paid leave" />
                    <SwitchField
                        control={form.control}
                        name="allowHalfDay"
                        label="Allow half days"
                        description="A single date can be taken as the first or second half."
                    />
                    <SwitchField
                        control={form.control}
                        name="countNonWorkingDays"
                        label="Count weekends and holidays"
                        description="For leave like maternity, where every calendar day counts."
                    />
                    <SwitchField
                        control={form.control}
                        name="isActive"
                        label="Active"
                        description="Inactive types cannot be applied for. Past leave is kept."
                    />
                </div>
            </FieldGroup>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={pending}>
                    {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    {type ? "Save changes" : "Create leave type"}
                </Button>
            </DialogFooter>
        </form>
    );
}
