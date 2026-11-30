"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { loginSchema, type LoginInput } from "@/features/auth/schemas";
import { getSafeRedirect } from "@/features/auth/utils/safe-redirect";
import { loginAction } from "@/server/actions/auth-actions";

export function LoginForm({ callbackUrl }: { callbackUrl?: string }) {
    const router = useRouter();
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<LoginInput>({
        resolver: zodResolver(loginSchema),
        defaultValues: { email: "", password: "" },
    });

    async function onSubmit(values: LoginInput) {
        setFormError(null);
        const result = await loginAction(values);
        if (!result.ok) {
            setFormError(result.error.message);
            form.resetField("password");
            return;
        }
        router.replace(getSafeRedirect(callbackUrl, { origin: window.location.origin }));
        router.refresh();
    }

    const { isSubmitting } = form.formState;

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup>
                <Controller
                    name="email"
                    control={form.control}
                    render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                            <FieldLabel htmlFor="login-email">Email</FieldLabel>
                            <Input
                                {...field}
                                id="login-email"
                                type="email"
                                inputMode="email"
                                autoComplete="username"
                                autoFocus
                                placeholder="you@geneza.example"
                                aria-invalid={fieldState.invalid}
                            />
                            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                        </Field>
                    )}
                />
                <Controller
                    name="password"
                    control={form.control}
                    render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                            <FieldLabel htmlFor="login-password">Password</FieldLabel>
                            <Input
                                {...field}
                                id="login-password"
                                type="password"
                                autoComplete="current-password"
                                aria-invalid={fieldState.invalid}
                            />
                            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                        </Field>
                    )}
                />
                {formError ? <FieldError>{formError}</FieldError> : null}
                <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
                    {isSubmitting ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    Sign in
                </Button>
            </FieldGroup>
        </form>
    );
}
