"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { Loader2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch, type Control, type FieldValues, type Path } from "react-hook-form";
import { SelectField, TextField, type SelectOption } from "@/components/layout/form-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Field,
    FieldContent,
    FieldDescription,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSet,
} from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CredentialsDialog, type IssuedCredentials } from "@/features/employees/components/credentials-dialog";
import {
    EMPLOYEE_STATUS_LABELS,
    EMPLOYEE_STATUSES,
    EMPLOYMENT_TYPE_LABELS,
    EMPLOYMENT_TYPES,
    GENDER_LABELS,
    GENDERS,
    type EmployeeStatus,
    type EmploymentType,
    type Gender,
} from "@/features/employees/constants";
import { useCreateEmployee, useGetEmployeeOptions, useUpdateEmployee } from "@/features/employees/hooks/use-employees";
import {
    createEmployeeSchema,
    updateEmployeeSchema,
    type CreateEmployeeData,
    type CreateEmployeeInput,
    type UpdateEmployeeData,
    type UpdateEmployeeInput,
} from "@/features/employees/schemas";
import { useGetDepartments, useGetDesignations } from "@/features/organization/hooks/use-organization";

/** What the edit form needs about an existing employee (work details plus HR-visible personal details). */
export type EditableEmployee = {
    id: string;
    firstName: string;
    lastName: string | null;
    dateOfJoining: string;
    employmentType: EmploymentType;
    status: EmployeeStatus;
    exitDate?: string | null;
    departmentId: string | null;
    designationId: string | null;
    managerId: string | null;
    teamLeadId: string | null;
    buddyId: string | null;
    workLocation: string | null;
    personal: Record<
        | "phone"
        | "personalEmail"
        | "dateOfBirth"
        | "gender"
        | "addressLine"
        | "city"
        | "state"
        | "postalCode"
        | "emergencyContactName"
        | "emergencyContactPhone"
        | "emergencyContactRelation",
        string | null
    >;
};

type EmployeeFormSheetProps = { open: boolean; onClose: () => void; employee?: EditableEmployee };

export function EmployeeFormSheet({ open, onClose, employee }: EmployeeFormSheetProps) {
    const [credentials, setCredentials] = useState<IssuedCredentials | null>(null);

    return (
        <>
            <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
                <SheetContent className="data-[side=right]:sm:max-w-xl">
                    {/* Mounted only while open so every opening starts from fresh defaults. */}
                    {open && employee ? (
                        <EditEmployeeForm key={employee.id} employee={employee} onClose={onClose} />
                    ) : null}
                    {open && !employee ? (
                        <CreateEmployeeForm
                            onClose={onClose}
                            onCreated={(issued) => {
                                onClose();
                                if (issued) setCredentials(issued);
                            }}
                        />
                    ) : null}
                </SheetContent>
            </Sheet>
            <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
        </>
    );
}

function useFormOptions() {
    const departments = useGetDepartments();
    const designations = useGetDesignations();
    const employees = useGetEmployeeOptions();

    return useMemo(
        () => ({
            departments: (departments.data ?? [])
                .filter((department) => department.isActive)
                .map((department): SelectOption => ({ value: department.id, label: department.name })),
            designations: (designations.data ?? [])
                .filter((designation) => designation.isActive)
                .map((designation): SelectOption => ({ value: designation.id, label: designation.name })),
            employees: (employees.data ?? []).map((person): SelectOption => ({
                value: person.id,
                label: `${person.name} (${person.employeeCode})`,
            })),
        }),
        [departments.data, designations.data, employees.data],
    );
}

const EMPLOYMENT_TYPE_OPTIONS = EMPLOYMENT_TYPES.map((value) => ({ value, label: EMPLOYMENT_TYPE_LABELS[value] }));
const GENDER_OPTIONS = GENDERS.map((value) => ({ value, label: GENDER_LABELS[value] }));
const STATUS_OPTIONS = EMPLOYEE_STATUSES.map((value) => ({ value, label: EMPLOYEE_STATUS_LABELS[value] }));

const EMPTY_PERSONAL = {
    phone: "",
    personalEmail: "",
    dateOfBirth: "",
    gender: null,
    addressLine: "",
    city: "",
    state: "",
    postalCode: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    emergencyContactRelation: "",
} as const;

function CreateEmployeeForm({
    onClose,
    onCreated,
}: {
    onClose: () => void;
    onCreated: (credentials: IssuedCredentials | null) => void;
}) {
    const options = useFormOptions();
    const mutation = useCreateEmployee();
    const form = useForm<CreateEmployeeInput, unknown, CreateEmployeeData>({
        resolver: zodResolver(createEmployeeSchema),
        defaultValues: {
            firstName: "",
            lastName: "",
            workEmail: "",
            dateOfJoining: format(new Date(), "yyyy-MM-dd"),
            employmentType: "FULL_TIME",
            departmentId: "",
            designationId: "",
            managerId: null,
            teamLeadId: null,
            buddyId: null,
            workLocation: "",
            createLogin: true,
            ...EMPTY_PERSONAL,
        },
    });

    function onSubmit(values: CreateEmployeeData) {
        mutation.mutate(values, {
            onSuccess: (result) =>
                onCreated(
                    result.temporaryPassword
                        ? { name: values.firstName, email: result.workEmail, password: result.temporaryPassword }
                        : null,
                ),
        });
    }

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col">
            <SheetHeader>
                <SheetTitle>Add employee</SheetTitle>
                <SheetDescription>
                    Creates the employee record, a GS-XXXX code and the joining checklist.
                </SheetDescription>
            </SheetHeader>
            <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-4">
                <EmploymentFields control={form.control} options={options} mode="create" />
                <Controller
                    name="createLogin"
                    control={form.control}
                    render={({ field }) => (
                        <Field orientation="horizontal">
                            <Checkbox
                                id="field-createLogin"
                                checked={field.value ?? true}
                                onCheckedChange={(checked) => field.onChange(checked)}
                            />
                            <FieldContent>
                                <FieldLabel htmlFor="field-createLogin">Create a sign-in account</FieldLabel>
                                <FieldDescription>
                                    The work email becomes the username. A one-time temporary password is shown after
                                    saving and must be changed at first sign-in.
                                </FieldDescription>
                            </FieldContent>
                        </Field>
                    )}
                />
                <PersonalFields control={form.control} />
            </div>
            <FormFooter pending={mutation.isPending} submitLabel="Create employee" onCancel={onClose} />
        </form>
    );
}

function EditEmployeeForm({ employee, onClose }: { employee: EditableEmployee; onClose: () => void }) {
    const options = useFormOptions();
    const mutation = useUpdateEmployee();
    const form = useForm<UpdateEmployeeInput, unknown, UpdateEmployeeData>({
        resolver: zodResolver(updateEmployeeSchema),
        defaultValues: {
            employeeId: employee.id,
            firstName: employee.firstName,
            lastName: employee.lastName ?? "",
            dateOfJoining: employee.dateOfJoining,
            employmentType: employee.employmentType,
            status: employee.status,
            exitDate: employee.exitDate ?? "",
            departmentId: employee.departmentId ?? "",
            designationId: employee.designationId ?? "",
            managerId: employee.managerId,
            teamLeadId: employee.teamLeadId,
            buddyId: employee.buddyId,
            workLocation: employee.workLocation ?? "",
            ...Object.fromEntries(Object.entries(employee.personal).map(([key, value]) => [key, value ?? ""])),
            gender: (employee.personal.gender as Gender | null) ?? null,
        },
    });
    const status = useWatch({ control: form.control, name: "status" });

    return (
        <form
            onSubmit={form.handleSubmit((values) => mutation.mutate(values, { onSuccess: onClose }))}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
        >
            <SheetHeader>
                <SheetTitle>Edit employee</SheetTitle>
                <SheetDescription>Changes are recorded in the audit log.</SheetDescription>
            </SheetHeader>
            <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-4">
                <EmploymentFields control={form.control} options={options} mode="edit" />
                <FieldSet>
                    <FieldLegend>Employment status</FieldLegend>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SelectField control={form.control} name="status" label="Status" options={STATUS_OPTIONS} />
                        {status === "EXITED" ? (
                            <TextField
                                control={form.control}
                                name="exitDate"
                                label="Last working day"
                                type="date"
                                description="Defaults to today."
                            />
                        ) : null}
                    </div>
                    {status === "EXITED" ? (
                        <FieldDescription>
                            Marking someone as exited deactivates their sign-in and removes them from the directory.
                            They must have no direct reports.
                        </FieldDescription>
                    ) : null}
                </FieldSet>
                <PersonalFields control={form.control} />
            </div>
            <FormFooter pending={mutation.isPending} submitLabel="Save changes" onCancel={onClose} />
        </form>
    );
}

type FormOptions = ReturnType<typeof useFormOptions>;

function EmploymentFields<T extends FieldValues>({
    control,
    options,
    mode,
}: {
    control: Control<T, unknown, unknown>;
    options: FormOptions;
    mode: "create" | "edit";
}) {
    const name = (value: string) => value as Path<T>;
    return (
        <FieldSet>
            <FieldLegend>Employment</FieldLegend>
            <FieldGroup className="gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField control={control} name={name("firstName")} label="First name" autoComplete="off" />
                    <TextField control={control} name={name("lastName")} label="Last name" autoComplete="off" />
                </div>
                {mode === "create" ? (
                    <TextField
                        control={control}
                        name={name("workEmail")}
                        label="Work email"
                        type="email"
                        autoComplete="off"
                        placeholder="name@geneza.example"
                    />
                ) : null}
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField control={control} name={name("dateOfJoining")} label="Date of joining" type="date" />
                    <SelectField
                        control={control}
                        name={name("employmentType")}
                        label="Employment type"
                        options={EMPLOYMENT_TYPE_OPTIONS}
                    />
                    <SelectField
                        control={control}
                        name={name("departmentId")}
                        label="Department"
                        options={options.departments}
                        placeholder="Select department"
                    />
                    <SelectField
                        control={control}
                        name={name("designationId")}
                        label="Designation"
                        options={options.designations}
                        placeholder="Select designation"
                    />
                    <SelectField
                        control={control}
                        name={name("managerId")}
                        label="Reports to"
                        options={options.employees}
                        noneLabel="No manager"
                        description="Approves leave and timesheets."
                    />
                    <SelectField
                        control={control}
                        name={name("teamLeadId")}
                        label="Team lead"
                        options={options.employees}
                        noneLabel="No team lead"
                    />
                    <SelectField
                        control={control}
                        name={name("buddyId")}
                        label="Onboarding buddy"
                        options={options.employees}
                        noneLabel="No buddy"
                    />
                    <TextField control={control} name={name("workLocation")} label="Work location" />
                </div>
            </FieldGroup>
        </FieldSet>
    );
}

function PersonalFields<T extends FieldValues>({ control }: { control: Control<T, unknown, unknown> }) {
    const name = (value: string) => value as Path<T>;
    return (
        <FieldSet>
            <FieldLegend>Personal details</FieldLegend>
            <FieldDescription>Visible only to HR and the employee.</FieldDescription>
            <FieldGroup className="gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField control={control} name={name("phone")} label="Phone" type="tel" />
                    <TextField control={control} name={name("personalEmail")} label="Personal email" type="email" />
                    <TextField control={control} name={name("dateOfBirth")} label="Date of birth" type="date" />
                    <SelectField
                        control={control}
                        name={name("gender")}
                        label="Gender"
                        options={GENDER_OPTIONS}
                        noneLabel="Not specified"
                    />
                </div>
                <TextField control={control} name={name("addressLine")} label="Address" />
                <div className="grid gap-4 sm:grid-cols-3">
                    <TextField control={control} name={name("city")} label="City" />
                    <TextField control={control} name={name("state")} label="State" />
                    <TextField control={control} name={name("postalCode")} label="Postal code" />
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                    <TextField control={control} name={name("emergencyContactName")} label="Emergency contact" />
                    <TextField
                        control={control}
                        name={name("emergencyContactPhone")}
                        label="Emergency phone"
                        type="tel"
                    />
                    <TextField control={control} name={name("emergencyContactRelation")} label="Relationship" />
                </div>
            </FieldGroup>
        </FieldSet>
    );
}

function FormFooter({
    pending,
    submitLabel,
    onCancel,
}: {
    pending: boolean;
    submitLabel: string;
    onCancel: () => void;
}) {
    return (
        <SheetFooter className="flex-row justify-end border-t">
            <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
                Cancel
            </Button>
            <Button type="submit" disabled={pending}>
                {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                {submitLabel}
            </Button>
        </SheetFooter>
    );
}
