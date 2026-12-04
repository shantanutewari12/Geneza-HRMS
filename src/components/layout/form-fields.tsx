"use client";

import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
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
                        // Empty string must not stay as the value: Base UI then matches no item and the trigger looks blank.
                        value={field.value ? field.value : noneLabel ? NONE : null}
                        items={items}
                        disabled={disabled}
                        onValueChange={(value) => field.onChange(value === NONE ? null : value)}
                    >
                        <SelectTrigger id={fieldId(name)} className="w-full" aria-invalid={fieldState.invalid}>
                            <SelectValue placeholder={placeholder} />
                        </SelectTrigger>
                        <SelectContent>
                            {items.map((item) => (
                                <SelectItem key={item.value} value={item.value} label={item.label}>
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

/** A number input. An empty box is stored as `null`, so optional limits ("no limit") are easy to express. */
export function NumberField<T extends FieldValues>({
    control,
    name,
    label,
    description,
    disabled,
    placeholder,
    step = 1,
    min,
    max,
}: BaseProps<T> & { placeholder?: string; step?: number; min?: number; max?: number }) {
    return (
        <Controller
            name={name}
            control={control}
            render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={fieldId(name)}>{label}</FieldLabel>
                    <Input
                        id={fieldId(name)}
                        type="number"
                        inputMode="decimal"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={field.value ?? ""}
                        onChange={(event) =>
                            field.onChange(event.target.value === "" ? null : Number(event.target.value))
                        }
                        step={step}
                        min={min}
                        max={max}
                        disabled={disabled}
                        placeholder={placeholder}
                        aria-invalid={fieldState.invalid}
                    />
                    {description ? <FieldDescription>{description}</FieldDescription> : null}
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
            )}
        />
    );
}

/** An on/off switch with its label and description beside it. */
export function SwitchField<T extends FieldValues>({ control, name, label, description, disabled }: BaseProps<T>) {
    return (
        <Controller
            name={name}
            control={control}
            render={({ field, fieldState }) => (
                <Field orientation="horizontal" data-invalid={fieldState.invalid}>
                    <div className="min-w-0 flex-1 space-y-0.5">
                        <FieldLabel htmlFor={fieldId(name)}>{label}</FieldLabel>
                        {description ? <FieldDescription>{description}</FieldDescription> : null}
                    </div>
                    <Switch
                        id={fieldId(name)}
                        checked={field.value === true}
                        onCheckedChange={(checked) => field.onChange(checked)}
                        disabled={disabled}
                    />
                </Field>
            )}
        />
    );
}
