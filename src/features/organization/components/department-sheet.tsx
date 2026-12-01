"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { SelectField, TextField } from "@/components/layout/form-fields";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useGetEmployeeOptions } from "@/features/employees/hooks/use-employees";
import { useCreateDepartment, useUpdateDepartment } from "@/features/organization/hooks/use-organization";
import {
    createDepartmentSchema,
    updateDepartmentSchema,
    type CreateDepartmentInput,
    type UpdateDepartmentInput,
} from "@/features/organization/schemas";

export type EditableDepartment = {
    id: string;
    name: string;
    code: string;
    description: string | null;
    headEmployeeId: string | null;
    isActive: boolean;
};

type DepartmentSheetProps = { open: boolean; onClose: () => void; department?: EditableDepartment };

export function DepartmentSheet({ open, onClose, department }: DepartmentSheetProps) {
    return (
        <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
            <SheetContent>
                {open ? (
                    <DepartmentForm key={department?.id ?? "new"} department={department} onClose={onClose} />
                ) : null}
            </SheetContent>
        </Sheet>
    );
}

function DepartmentForm({ department, onClose }: { department?: EditableDepartment; onClose: () => void }) {
    const create = useCreateDepartment();
    const update = useUpdateDepartment();
    const employees = useGetEmployeeOptions();
    const options = useMemo(
        () =>
            (employees.data ?? []).map((person) => ({
                value: person.id,
                label: `${person.name} (${person.employeeCode})`,
            })),
        [employees.data],
    );

    const form = useForm<CreateDepartmentInput & Partial<UpdateDepartmentInput>>({
        resolver: zodResolver(department ? updateDepartmentSchema : createDepartmentSchema),
        defaultValues: {
            departmentId: department?.id,
            name: department?.name ?? "",
            code: department?.code ?? "",
            description: department?.description ?? "",
            headEmployeeId: department?.headEmployeeId ?? null,
            isActive: department?.isActive ?? true,
        },
    });
    const pending = create.isPending || update.isPending;

    function onSubmit(values: CreateDepartmentInput & Partial<UpdateDepartmentInput>) {
        if (department) {
            update.mutate(
                { ...values, departmentId: department.id, isActive: values.isActive ?? true } as UpdateDepartmentInput,
                { onSuccess: onClose },
            );
        } else {
            create.mutate(values, { onSuccess: onClose });
        }
    }

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col">
            <SheetHeader>
                <SheetTitle>{department ? "Edit department" : "Add department"}</SheetTitle>
                <SheetDescription>
                    The head gets department-wide access if they hold the HOD / Manager role.
                </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-4">
                <FieldGroup className="gap-4">
                    <TextField control={form.control} name="name" label="Name" autoComplete="off" />
                    <TextField
                        control={form.control}
                        name="code"
                        label="Code"
                        description="2 to 10 letters or numbers, e.g. ENG."
                        autoComplete="off"
                    />
                    <TextField control={form.control} name="description" label="Description" multiline />
                    <SelectField
                        control={form.control}
                        name="headEmployeeId"
                        label="Head of department"
                        options={options}
                        noneLabel="No head"
                    />
                    {department ? (
                        <Controller
                            name="isActive"
                            control={form.control}
                            render={({ field }) => (
                                <Field orientation="horizontal">
                                    <Switch
                                        id="field-isActive"
                                        checked={field.value ?? true}
                                        onCheckedChange={field.onChange}
                                    />
                                    <FieldContent>
                                        <FieldLabel htmlFor="field-isActive">Active</FieldLabel>
                                        <FieldDescription>
                                            Inactive departments cannot receive new employees. A department with
                                            employees cannot be deactivated.
                                        </FieldDescription>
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
                    {department ? "Save changes" : "Create department"}
                </Button>
            </SheetFooter>
        </form>
    );
}
