"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { TextField } from "@/components/layout/form-fields";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useCreateDesignation, useUpdateDesignation } from "@/features/organization/hooks/use-organization";
import {
    createDesignationSchema,
    updateDesignationSchema,
    type CreateDesignationInput,
    type UpdateDesignationInput,
} from "@/features/organization/schemas";

export type EditableDesignation = { id: string; name: string; isActive: boolean };

type DesignationSheetProps = { open: boolean; onClose: () => void; designation?: EditableDesignation };

export function DesignationSheet({ open, onClose, designation }: DesignationSheetProps) {
    return (
        <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
            <SheetContent>
                {open ? (
                    <DesignationForm key={designation?.id ?? "new"} designation={designation} onClose={onClose} />
                ) : null}
            </SheetContent>
        </Sheet>
    );
}

function DesignationForm({ designation, onClose }: { designation?: EditableDesignation; onClose: () => void }) {
    const create = useCreateDesignation();
    const update = useUpdateDesignation();
    const form = useForm<CreateDesignationInput & { isActive?: boolean }>({
        resolver: zodResolver(designation ? updateDesignationSchema : createDesignationSchema),
        defaultValues: {
            ...(designation ? { designationId: designation.id } : {}),
            name: designation?.name ?? "",
            isActive: designation?.isActive ?? true,
        },
    });
    const pending = create.isPending || update.isPending;

    function onSubmit(values: CreateDesignationInput & { isActive?: boolean }) {
        if (designation) {
            const input: UpdateDesignationInput = {
                designationId: designation.id,
                name: values.name,
                isActive: values.isActive ?? true,
            };
            update.mutate(input, { onSuccess: onClose });
        } else {
            create.mutate({ name: values.name }, { onSuccess: onClose });
        }
    }

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col">
            <SheetHeader>
                <SheetTitle>{designation ? "Edit designation" : "Add designation"}</SheetTitle>
                <SheetDescription>Job titles assigned to employees.</SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-4">
                <FieldGroup className="gap-4">
                    <TextField control={form.control} name="name" label="Name" autoComplete="off" />
                    {designation ? (
                        <Controller
                            name="isActive"
                            control={form.control}
                            render={({ field }) => (
                                <Field orientation="horizontal">
                                    <Switch
                                        id="field-designation-active"
                                        checked={field.value ?? true}
                                        onCheckedChange={field.onChange}
                                    />
                                    <FieldContent>
                                        <FieldLabel htmlFor="field-designation-active">Active</FieldLabel>
                                        <FieldDescription>A designation in use cannot be deactivated.</FieldDescription>
                                    </FieldContent>
                                </Field>
                            )}
                        />
                    ) : null}
                </FieldGroup>
            </div>
            <SheetFooter className="flex-row justify-end border-t">
                <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={pending}>
                    {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    {designation ? "Save changes" : "Create designation"}
                </Button>
            </SheetFooter>
        </form>
    );
}
