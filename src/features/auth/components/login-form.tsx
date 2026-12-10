"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { EyeIcon, EyeOffIcon, Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { loginSchema, type LoginInput } from "@/features/auth/schemas";
import { getSafeRedirect } from "@/features/auth/utils/safe-redirect";
import { cn } from "@/lib/utils";
import { loginAction } from "@/server/actions/auth-actions";

export function LoginForm({ callbackUrl }: { callbackUrl?: string }) {
    const router = useRouter();
    const [formError, setFormError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);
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
                            <div className="relative">
                                {/* Native input: Base UI Input can keep type="password" after toggle. */}
                                <input
                                    {...field}
                                    id="login-password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="current-password"
                                    aria-invalid={fieldState.invalid || undefined}
                                    className={cn(
                                        "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 pr-10 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
                                    )}
                                />
                                <button
                                    type="button"
                                    className="absolute top-1/2 right-1 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => setShowPassword((open) => !open)}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                    aria-pressed={showPassword}
                                >
                                    {showPassword ? (
                                        <EyeOffIcon className="size-4" aria-hidden />
                                    ) : (
                                        <EyeIcon className="size-4" aria-hidden />
                                    )}
                                </button>
                            </div>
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
