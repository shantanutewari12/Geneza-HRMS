"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { changePasswordSchema, type ChangePasswordInput } from "@/features/auth/schemas";
import { unwrapAction } from "@/lib/actions/action-result";
import { changePasswordAction } from "@/server/actions/auth-actions";

const FIELDS = [
    { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
    { name: "newPassword", label: "New password", autoComplete: "new-password" },
    { name: "confirmPassword", label: "Confirm new password", autoComplete: "new-password" },
] as const;

export function ChangePasswordForm() {
    const router = useRouter();
    const form = useForm<ChangePasswordInput>({
        resolver: zodResolver(changePasswordSchema),
        defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    });

    const mutation = useMutation({
        mutationFn: async (values: ChangePasswordInput) => unwrapAction(await changePasswordAction(values)),
        onSuccess: () => {
            // Password change bumps tokenVersion, so the current session is no longer valid on the next request.
            toast.success("Password changed. Please sign in again.");
            router.replace("/login");
            router.refresh();
        },
        onError: (error) => toast.error(error.message),
    });

    return (
        <form onSubmit={form.handleSubmit((values) => mutation.mutate(values))} noValidate>
            <FieldGroup>
                {FIELDS.map(({ name, label, autoComplete }) => (
                    <Controller
                        key={name}
                        name={name}
                        control={form.control}
                        render={({ field, fieldState }) => (
                            <Field data-invalid={fieldState.invalid}>
                                <FieldLabel htmlFor={`cp-${name}`}>{label}</FieldLabel>
                                <Input
                                    {...field}
                                    id={`cp-${name}`}
                                    type="password"
                                    autoComplete={autoComplete}
                                    aria-invalid={fieldState.invalid}
                                />
                                {name === "newPassword" ? (
                                    <FieldDescription>
                                        At least 10 characters with upper and lower case letters and a number.
                                    </FieldDescription>
                                ) : null}
                                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                            </Field>
                        )}
                    />
                ))}
                <Button type="submit" disabled={mutation.isPending} className="w-full sm:w-auto">
                    {mutation.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    Change password
                </Button>
            </FieldGroup>
        </form>
    );
}
