import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSafeRedirect } from "@/features/auth/utils/safe-redirect";
import { getCurrentActor } from "@/server/access-control/current-actor";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
    const { callbackUrl } = await searchParams;

    // Already signed in (with a session that is still valid in the database): skip the form.
    if (await getCurrentActor()) {
        const requestHeaders = await headers();
        const proto = requestHeaders.get("x-forwarded-proto") ?? "http";
        const origin = `${proto}://${requestHeaders.get("host")}`;
        redirect(getSafeRedirect(callbackUrl, { origin }));
    }

    return (
        <Card className="w-full max-w-sm">
            <CardHeader className="items-center text-center">
                <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary font-semibold text-primary-foreground">
                    G
                </div>
                <CardTitle className="text-lg">Geneza HRMS</CardTitle>
                <CardDescription>Sign in with your company account</CardDescription>
            </CardHeader>
            <CardContent>
                <LoginForm callbackUrl={callbackUrl} />
            </CardContent>
        </Card>
    );
}
