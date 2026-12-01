"use client";

import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type BaseProps<T extends FieldValues> = {
    control: Control<T, unknown, unknown>;
    name: Path<T>;
    label: string;
    description?: string;
    disabled?: boolean;
};

const fieldId = (name: string) => `field-${name.replaceAll(".", "-")}`;

export function TextField<T extends FieldValues>({
    control,
    name,
    label,
    description,
    disabled,
    type = "text",
    placeholder,
    autoComplete,
    multiline,
}: BaseProps<T> & {
    type?: "text" | "email" | "tel" | "date" | "time";
    placeholder?: string;
    autoComplete?: string;
    multiline?: boolean;
}) {
    return (
        <Controller
            name={name}
            control={control}
            render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={fieldId(name)}>{label}</FieldLabel>
                    {multiline ? (
                        <Textarea
                            {...field}
                            value={field.value ?? ""}
                            id={fieldId(name)}
                            disabled={disabled}
                            placeholder={placeholder}
                            aria-invalid={fieldState.invalid}
                        />
                    ) : (
                        <Input
                            {...field}
                            value={field.value ?? ""}
                            id={fieldId(name)}
                            type={type}
                            disabled={disabled}
                            placeholder={placeholder}
                            autoComplete={autoComplete}
                            aria-invalid={fieldState.invalid}
                        />
                    )}
                    {description ? <FieldDescription>{description}</FieldDescription> : null}
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
            )}
        />
    );
}

export type SelectOption = { value: string; label: string };

/** Sentinel for "no value": Base UI Select items need a non-null value to be selectable. */
const NONE = "__none__";

export function SelectField<T extends FieldValues>({
    control,
    name,
    label,
    description,
    disabled,
    options,
    placeholder = "Select…",
    /** Adds a "None" choice that stores `null`. */
    noneLabel,
}: BaseProps<T> & { options: SelectOption[]; placeholder?: string; noneLabel?: string }) {
    const items = noneLabel ? [{ value: NONE, label: noneLabel }, ...options] : options;
    return (
        <Controller
            name={name}
            control={control}
            render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={fieldId(name)}>{label}</FieldLabel>
                    <Select
                        value={field.value ?? (noneLabel ? NONE : null)}
                        items={items}
                        disabled={disabled}
                        onValueChange={(value) => field.onChange(value === NONE ? null : value)}
                    >
                        <SelectTrigger id={fieldId(name)} className="w-full" aria-invalid={fieldState.invalid}>
                            <SelectValue placeholder={placeholder} />
                        </SelectTrigger>
                        <SelectContent>
                            {items.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                    {item.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {description ? <FieldDescription>{description}</FieldDescription> : null}
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
            )}
        />
    );
}
