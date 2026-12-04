"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon, PlusIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SelectField, TextField } from "@/components/layout/form-fields";
import { StatusBadge } from "@/components/layout/status-badge";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { useGetEmployeeOptions } from "@/features/employees/hooks/use-employees";
import {
    useClosePayrollPeriod,
    useCreatePayrollPeriod,
    useCreatePayslip,
    useGetPayrollPeriods,
    useGetPeriodPayslips,
    usePublishPayslip,
    useUnpublishPayslip,
} from "@/features/payroll/hooks/use-payroll";
import { createPayrollPeriodSchema } from "@/features/payroll/schemas";
import { buildPayrollPeriodLabel, formatMoney } from "@/features/payroll/utils/payroll-format";
import { cn } from "@/lib/utils";
import type { PayrollPeriodView, PayslipView } from "@/server/services/payroll";

const MONTH_OPTIONS = [
    { value: "1", label: "January" },
    { value: "2", label: "February" },
    { value: "3", label: "March" },
    { value: "4", label: "April" },
    { value: "5", label: "May" },
    { value: "6", label: "June" },
    { value: "7", label: "July" },
    { value: "8", label: "August" },
    { value: "9", label: "September" },
    { value: "10", label: "October" },
    { value: "11", label: "November" },
    { value: "12", label: "December" },
];

const periodFormSchema = z.object({
    year: z.coerce.number().int().min(2000).max(2100),
    month: z.coerce.number().int().min(1).max(12),
});

type PeriodFormValues = z.input<typeof periodFormSchema>;

const moneyField = z.coerce
    .number({ error: "Enter an amount" })
    .finite("Enter a valid amount")
    .min(0, "Amount cannot be negative")
    .max(9_999_999_999.99, "Amount is too large");

const createFormSchema = z.object({
    employeeId: z.uuid("Choose an employee"),
    periodId: z.uuid(),
    currency: z.string().trim().min(3).max(3).default("INR"),
    gross: moneyField,
    net: moneyField,
    basic: moneyField,
    hra: moneyField,
    allowances: moneyField,
    deductions: moneyField,
    bonus: moneyField.default(0),
    exGratia: moneyField.default(0),
    notes: z
        .string()
        .trim()
        .max(2000)
        .nullish()
        .transform((value) => (value ? value : null)),
});

type CreateFormValues = z.input<typeof createFormSchema>;

function toNumber(value: unknown): number {
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
}

function MoneyField({
    control,
    name,
    label,
}: {
    control: ReturnType<typeof useForm<CreateFormValues>>["control"];
    name: keyof CreateFormValues;
    label: string;
}) {
    return (
        <Controller
            control={control}
            name={name}
            render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={`field-${String(name)}`}>{label}</FieldLabel>
                    <Input
                        id={`field-${String(name)}`}
                        type="number"
                        step="0.01"
                        min={0}
                        value={field.value === null || field.value === undefined ? "" : String(field.value)}
                        onChange={(event) => field.onChange(event.target.value === "" ? "" : event.target.value)}
                        onBlur={field.onBlur}
                        aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
                </Field>
            )}
        />
    );
}

/** Payroll admin: periods, create/list payslips, publish / unpublish. */
export function PayrollManage() {
    const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);

    return (
        <div className="space-y-4">
            <PeriodsAdmin selectedPeriodId={selectedPeriodId} onSelectPeriod={setSelectedPeriodId} />
            {selectedPeriodId ? <PayslipsAdmin key={selectedPeriodId} periodId={selectedPeriodId} /> : null}
        </div>
    );
}

function PeriodsAdmin({
    selectedPeriodId,
    onSelectPeriod,
}: {
    selectedPeriodId: string | null;
    onSelectPeriod: (id: string) => void;
}) {
    const [page, setPage] = useState(1);
    const [creating, setCreating] = useState(false);
    const [closingId, setClosingId] = useState<string | null>(null);
    const query = useGetPayrollPeriods(page);
    const createMutation = useCreatePayrollPeriod();
    const closeMutation = useClosePayrollPeriod();
    const now = new Date();
    const form = useForm<PeriodFormValues>({
        resolver: zodResolver(periodFormSchema),
        defaultValues: {
            year: String(now.getFullYear()),
            month: String(now.getMonth() + 1),
        },
    });
    const year = Number(useWatch({ control: form.control, name: "year" }));
    const month = Number(useWatch({ control: form.control, name: "month" }));
    const previewLabel =
        Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12
            ? buildPayrollPeriodLabel(year, month)
            : "";

    return (
        <Card>
            <CardHeader>
                <CardTitle>Payroll periods</CardTitle>
                <CardDescription>
                    Open a month, enter amounts to generate draft payslips, then publish. Closing blocks further edits.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex justify-end">
                    <Button onClick={() => setCreating(true)}>
                        <PlusIcon /> New period
                    </Button>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={query.data?.total === 0}
                    emptyTitle="No payroll periods yet"
                    emptyDescription="Create the first open month to start creating payslips."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Label</TableHead>
                                <TableHead>Year / month</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-44" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.items.map((period: PayrollPeriodView) => (
                                <TableRow
                                    key={period.id}
                                    data-state={selectedPeriodId === period.id ? "selected" : undefined}
                                >
                                    <TableCell className="font-medium">{period.label}</TableCell>
                                    <TableCell className="tabular-nums">
                                        {period.year}-{String(period.month).padStart(2, "0")}
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={period.status} />
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant={selectedPeriodId === period.id ? "default" : "outline"}
                                                onClick={() => onSelectPeriod(period.id)}
                                            >
                                                Payslips
                                            </Button>
                                            {period.status === "OPEN" ? (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => setClosingId(period.id)}
                                                >
                                                    Close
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
                            totalItems={query.data.total}
                            pageSize={query.data.pageSize}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>

            <Dialog open={creating} onOpenChange={setCreating}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>New payroll period</DialogTitle>
                        <DialogDescription>
                            Label is generated automatically{previewLabel ? ` (${previewLabel})` : ""}.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            const parsed = createPayrollPeriodSchema.parse(periodFormSchema.parse(values));
                            const created = await createMutation.mutateAsync(parsed);
                            form.reset({
                                year: String(now.getFullYear()),
                                month: String(now.getMonth() + 1),
                            });
                            setCreating(false);
                            onSelectPeriod(created.periodId);
                        })}
                    >
                        <FieldGroup className="grid gap-4 sm:grid-cols-2">
                            <Controller
                                control={form.control}
                                name="year"
                                render={({ field, fieldState }) => (
                                    <Field data-invalid={fieldState.invalid}>
                                        <FieldLabel htmlFor="field-year">Year</FieldLabel>
                                        <Input
                                            id="field-year"
                                            type="number"
                                            value={field.value === undefined ? "" : String(field.value)}
                                            onChange={(event) => field.onChange(event.target.value)}
                                            onBlur={field.onBlur}
                                            aria-invalid={fieldState.invalid}
                                        />
                                        {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
                                    </Field>
                                )}
                            />
                            <SelectField control={form.control} name="month" label="Month" options={MONTH_OPTIONS} />
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setCreating(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={createMutation.isPending}>
                                {createMutation.isPending ? <Loader2Icon className="animate-spin" /> : null}
                                Create
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <AlertDialog open={closingId !== null} onOpenChange={(open) => !open && setClosingId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Close this period?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Closing stops new payslips and edits. Published payslips stay available to employees.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={async () => {
                                if (!closingId) return;
                                await closeMutation.mutateAsync(closingId);
                                setClosingId(null);
                            }}
                        >
                            Close period
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}

function PayslipsAdmin({ periodId }: { periodId: string }) {
    const [page, setPage] = useState(1);
    const [creating, setCreating] = useState(false);
    const query = useGetPeriodPayslips(periodId, page);
    const employees = useGetEmployeeOptions(true);
    const createMutation = useCreatePayslip();
    const publishMutation = usePublishPayslip();
    const unpublishMutation = useUnpublishPayslip();
    const period = query.data?.period;
    const canEdit = period?.status === "OPEN";

    const employeeOptions = useMemo(
        () =>
            (employees.data ?? []).map((item) => ({
                value: item.id,
                label: `${item.name} (${item.employeeCode})`,
            })),
        [employees.data],
    );

    const form = useForm<CreateFormValues>({
        resolver: zodResolver(createFormSchema),
        defaultValues: {
            employeeId: "",
            periodId,
            currency: "INR",
            gross: 0,
            net: 0,
            basic: 0,
            hra: 0,
            allowances: 0,
            deductions: 0,
            bonus: 0,
            exGratia: 0,
            notes: null,
        },
    });

    const basic = useWatch({ control: form.control, name: "basic" });
    const hra = useWatch({ control: form.control, name: "hra" });
    const allowances = useWatch({ control: form.control, name: "allowances" });
    const bonus = useWatch({ control: form.control, name: "bonus" });
    const exGratia = useWatch({ control: form.control, name: "exGratia" });
    const deductions = useWatch({ control: form.control, name: "deductions" });

    useEffect(() => {
        const gross = toNumber(basic) + toNumber(hra) + toNumber(allowances) + toNumber(bonus) + toNumber(exGratia);
        const net = Math.max(0, gross - toNumber(deductions));
        form.setValue("gross", Math.round(gross * 100) / 100, { shouldDirty: true, shouldValidate: false });
        form.setValue("net", Math.round(net * 100) / 100, { shouldDirty: true, shouldValidate: false });
    }, [basic, hra, allowances, bonus, exGratia, deductions, form]);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Payslips{period ? ` · ${period.label}` : ""}</CardTitle>
                <CardDescription>
                    Enter salary amounts to generate a Geneza-format PDF as a draft, then publish for the employee.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex justify-end">
                    <Button disabled={!canEdit} onClick={() => setCreating(true)}>
                        <PlusIcon /> Create payslip
                    </Button>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={query.data?.total === 0}
                    emptyTitle="No payslips in this period"
                    emptyDescription="Enter amounts for an employee to generate a draft payslip PDF."
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Employee</TableHead>
                                <TableHead>Net</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-52" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.items.map((item: PayslipView) => (
                                <TableRow key={item.id}>
                                    <TableCell className="font-medium">
                                        {item.employeeName}
                                        {item.employeeCode ? (
                                            <span className="block text-xs text-muted-foreground">
                                                {item.employeeCode}
                                            </span>
                                        ) : null}
                                    </TableCell>
                                    <TableCell className="tabular-nums">
                                        {formatMoney(item.net, item.currency)}
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={item.status} />
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-2">
                                            <a
                                                href={`/api/payroll/payslips/${item.id}/download`}
                                                rel="noopener"
                                                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                                            >
                                                PDF
                                            </a>
                                            {item.status === "DRAFT" ? (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={publishMutation.isPending}
                                                    onClick={() => publishMutation.mutate(item.id)}
                                                >
                                                    Publish
                                                </Button>
                                            ) : canEdit ? (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={unpublishMutation.isPending}
                                                    onClick={() => unpublishMutation.mutate(item.id)}
                                                >
                                                    Unpublish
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
                            totalItems={query.data.total}
                            pageSize={query.data.pageSize}
                            onPageChange={setPage}
                        />
                    ) : null}
                </DataWrapper>
            </CardContent>

            <Dialog
                open={creating}
                onOpenChange={(open) => {
                    setCreating(open);
                    if (!open) {
                        form.reset({
                            employeeId: "",
                            periodId,
                            currency: "INR",
                            gross: 0,
                            net: 0,
                            basic: 0,
                            hra: 0,
                            allowances: 0,
                            deductions: 0,
                            bonus: 0,
                            exGratia: 0,
                            notes: null,
                        });
                    }
                }}
            >
                <DialogContent className="sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Create payslip</DialogTitle>
                        <DialogDescription>
                            Amounts generate a Geneza-format PDF. Gross and net are suggested from the lines below (you
                            can override). Re-saving the same employee in this period updates the draft.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={form.handleSubmit(async (values) => {
                            const parsed = createFormSchema.parse(values);
                            await createMutation.mutateAsync({
                                employeeId: parsed.employeeId,
                                periodId,
                                currency: parsed.currency ?? "INR",
                                gross: parsed.gross,
                                net: parsed.net,
                                basic: parsed.basic,
                                hra: parsed.hra,
                                allowances: parsed.allowances,
                                deductions: parsed.deductions,
                                bonus: parsed.bonus ?? 0,
                                exGratia: parsed.exGratia ?? 0,
                                notes: parsed.notes,
                            });
                            setCreating(false);
                        })}
                    >
                        <FieldGroup className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5 sm:col-span-2">
                                <SelectField
                                    control={form.control}
                                    name="employeeId"
                                    label="Employee"
                                    options={employeeOptions}
                                    placeholder={
                                        employees.isLoading
                                            ? "Loading employees…"
                                            : employees.isError
                                              ? "Could not load employees"
                                              : "Choose employee"
                                    }
                                    disabled={employees.isLoading || employees.isError || employeeOptions.length === 0}
                                />
                                {employees.isError ? (
                                    <p className="text-sm text-destructive">
                                        {employees.error instanceof Error
                                            ? employees.error.message
                                            : "Could not load employees. Try again."}{" "}
                                        <button
                                            type="button"
                                            className="underline underline-offset-2"
                                            onClick={() => void employees.refetch()}
                                        >
                                            Retry
                                        </button>
                                    </p>
                                ) : null}
                                {!employees.isLoading && !employees.isError && employeeOptions.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">
                                        No active employees found to attach a payslip to.
                                    </p>
                                ) : null}
                            </div>
                            <MoneyField control={form.control} name="basic" label="Basic" />
                            <MoneyField control={form.control} name="hra" label="HRA" />
                            <MoneyField control={form.control} name="allowances" label="Allowances" />
                            <MoneyField control={form.control} name="deductions" label="Deductions" />
                            <MoneyField control={form.control} name="bonus" label="Bonus" />
                            <MoneyField control={form.control} name="exGratia" label="Ex-gratia" />
                            <MoneyField control={form.control} name="gross" label="Gross" />
                            <MoneyField control={form.control} name="net" label="Net" />
                        </FieldGroup>
                        <TextField control={form.control} name="notes" label="Notes (optional)" />
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setCreating(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={createMutation.isPending}>
                                {createMutation.isPending ? <Loader2Icon className="animate-spin" /> : null}
                                Save draft
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
