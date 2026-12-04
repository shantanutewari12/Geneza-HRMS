"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronLeftIcon, ChevronRightIcon, PartyPopperIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SelectField, TextField } from "@/components/layout/form-fields";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { isWeeklyOff } from "@/features/attendance/utils/attendance-rules";
import { addDays, daysInMonth, istWeekday, parseMonthKey, shiftMonth } from "@/features/attendance/utils/ist";
import { COMPANY_EVENT_SCOPES, COMPANY_EVENT_SCOPE_LABELS } from "@/features/calendar/constants";
import {
    useCreateCompanyEvent,
    useDeleteCompanyEvent,
    useGetCompanyCalendar,
} from "@/features/calendar/hooks/use-calendar";
import { useGetDepartments } from "@/features/organization/hooks/use-organization";
import { formatDateKey } from "@/lib/date";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const eventFormSchema = z.object({
    title: z.string().trim().min(1).max(160),
    description: z.string().optional(),
    startDate: z.string().min(1),
    endDate: z.string().min(1),
    scope: z.enum(COMPANY_EVENT_SCOPES),
    departmentId: z.string().optional(),
});

type EventFormValues = z.input<typeof eventFormSchema>;

type CompanyCalendarProps = {
    initialMonth: string;
    today: string;
    canManage: boolean;
};

export function CompanyCalendar({ initialMonth, today, canManage }: CompanyCalendarProps) {
    const [month, setMonth] = useState(initialMonth);
    const [selected, setSelected] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const query = useGetCompanyCalendar(month);
    const create = useCreateCompanyEvent();
    const remove = useDeleteCompanyEvent();
    const departments = useGetDepartments();
    const form = useForm<EventFormValues>({
        resolver: zodResolver(eventFormSchema),
        defaultValues: {
            title: "",
            description: "",
            startDate: today,
            endDate: today,
            scope: "COMPANY",
            departmentId: "",
        },
    });
    const scope = useWatch({ control: form.control, name: "scope" });

    const dates = useMemo(() => {
        const parsed = parseMonthKey(month);
        if (!parsed) return [];
        const first = `${month}-01`;
        return Array.from({ length: daysInMonth(parsed.year, parsed.month) }, (_, index) => addDays(first, index));
    }, [month]);

    const holidayRows = query.data?.holidays;
    const eventRows = query.data?.events;
    const holidays = useMemo(
        () => new Map((holidayRows ?? []).map((holiday) => [holiday.date, holiday.name])),
        [holidayRows],
    );
    const eventsByDate = useMemo(() => {
        const map = new Map<string, NonNullable<typeof eventRows>>();
        for (const event of eventRows ?? []) {
            let cursor = event.startDate;
            while (cursor <= event.endDate) {
                const list = map.get(cursor) ?? [];
                list.push(event);
                map.set(cursor, list);
                cursor = addDays(cursor, 1);
            }
        }
        return map;
    }, [eventRows]);

    const activeDate = selected ?? (today.slice(0, 7) === month ? today : `${month}-01`);
    const leadingBlanks = dates[0] ? (istWeekday(dates[0]) + 6) % 7 : 0;
    const trailingBlanks = (7 - ((leadingBlanks + dates.length) % 7)) % 7;

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                    Holidays and company events. Leave calendar remains under{" "}
                    <Link href="/leave" className="underline underline-offset-2">
                        My leave
                    </Link>
                    .
                </p>
                {canManage ? (
                    <Button onClick={() => setOpen(true)}>
                        <PlusIcon /> Add event
                    </Button>
                ) : null}
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">{formatDateKey(`${month}-01`, "MMMM yyyy")}</CardTitle>
                        <CardDescription>Company calendar</CardDescription>
                        <CardAction className="flex gap-1">
                            <Button size="icon-sm" variant="outline" onClick={() => setMonth(shiftMonth(month, -1))}>
                                <ChevronLeftIcon />
                            </Button>
                            <Button size="icon-sm" variant="outline" onClick={() => setMonth(shiftMonth(month, 1))}>
                                <ChevronRightIcon />
                            </Button>
                        </CardAction>
                    </CardHeader>
                    <CardContent>
                        <DataWrapper
                            isLoading={query.isLoading}
                            isError={query.isError}
                            error={query.error}
                            onRetry={() => void query.refetch()}
                        >
                            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
                                {WEEKDAYS.map((day) => (
                                    <div key={day} className="py-1 font-medium">
                                        {day}
                                    </div>
                                ))}
                                {Array.from({ length: leadingBlanks }).map((_, index) => (
                                    <div key={`lead-${index}`} />
                                ))}
                                {dates.map((date) => {
                                    const holiday = holidays.get(date);
                                    const dayEvents = eventsByDate.get(date) ?? [];
                                    const weekOff = isWeeklyOff(date);
                                    return (
                                        <button
                                            key={date}
                                            type="button"
                                            onClick={() => setSelected(date)}
                                            className={cn(
                                                "min-h-20 rounded-md border p-1 text-left transition-colors",
                                                activeDate === date
                                                    ? "border-primary bg-primary/5"
                                                    : "border-transparent hover:bg-muted/50",
                                                weekOff && "bg-muted/30",
                                            )}
                                        >
                                            <div className="flex items-center justify-between text-xs">
                                                <span className="font-medium">{Number(date.slice(-2))}</span>
                                                {holiday ? <PartyPopperIcon className="size-3 text-amber-600" /> : null}
                                            </div>
                                            <div className="mt-1 space-y-0.5">
                                                {holiday ? (
                                                    <p className="truncate rounded bg-amber-500/15 px-1 text-[10px] text-amber-800">
                                                        {holiday}
                                                    </p>
                                                ) : null}
                                                {dayEvents.slice(0, 2).map((event) => (
                                                    <p
                                                        key={event.id}
                                                        className="truncate rounded bg-sky-500/15 px-1 text-[10px] text-sky-900"
                                                    >
                                                        {event.title}
                                                    </p>
                                                ))}
                                            </div>
                                        </button>
                                    );
                                })}
                                {Array.from({ length: trailingBlanks }).map((_, index) => (
                                    <div key={`trail-${index}`} />
                                ))}
                            </div>
                        </DataWrapper>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">{formatDateKey(activeDate, "d MMM yyyy")}</CardTitle>
                        <CardDescription>Day details</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {holidays.get(activeDate) ? (
                            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                                Holiday: {holidays.get(activeDate)}
                            </div>
                        ) : null}
                        {(eventsByDate.get(activeDate) ?? []).length === 0 && !holidays.get(activeDate) ? (
                            <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
                        ) : null}
                        {(eventsByDate.get(activeDate) ?? []).map((event) => (
                            <div key={event.id} className="space-y-2 rounded-md border p-3">
                                <div className="font-medium">{event.title}</div>
                                <p className="text-xs text-muted-foreground">
                                    {event.scopeLabel}
                                    {event.departmentName ? ` · ${event.departmentName}` : ""}
                                    {event.startDate !== event.endDate
                                        ? ` · ${event.startDate} → ${event.endDate}`
                                        : ""}
                                </p>
                                {event.description ? (
                                    <p className="text-sm text-muted-foreground">{event.description}</p>
                                ) : null}
                                {canManage ? (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={remove.isPending}
                                        onClick={() => remove.mutate(event.id)}
                                    >
                                        Delete
                                    </Button>
                                ) : null}
                            </div>
                        ))}
                        <Link href="/leave" className={buttonVariants({ variant: "outline", size: "sm" })}>
                            Open leave calendar
                        </Link>
                    </CardContent>
                </Card>
            </div>

            {canManage ? (
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Add company event</DialogTitle>
                            <DialogDescription>Shown on the company calendar for matching employees.</DialogDescription>
                        </DialogHeader>
                        <form
                            className="space-y-4"
                            onSubmit={form.handleSubmit(async (values) => {
                                await create.mutateAsync({
                                    title: values.title,
                                    description: values.description || null,
                                    startDate: values.startDate,
                                    endDate: values.endDate,
                                    scope: values.scope,
                                    departmentId: values.scope === "DEPARTMENT" ? values.departmentId || null : null,
                                });
                                setOpen(false);
                                form.reset({
                                    title: "",
                                    description: "",
                                    startDate: today,
                                    endDate: today,
                                    scope: "COMPANY",
                                    departmentId: "",
                                });
                            })}
                        >
                            <FieldGroup>
                                <TextField control={form.control} name="title" label="Title" />
                                <TextField control={form.control} name="description" label="Description" multiline />
                                <TextField control={form.control} name="startDate" label="Start date" type="date" />
                                <TextField control={form.control} name="endDate" label="End date" type="date" />
                                <SelectField
                                    control={form.control}
                                    name="scope"
                                    label="Scope"
                                    options={COMPANY_EVENT_SCOPES.map((value) => ({
                                        value,
                                        label: COMPANY_EVENT_SCOPE_LABELS[value],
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
                                    Create
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            ) : null}
        </div>
    );
}
