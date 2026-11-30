import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Full-page gate shown instead of the app while the user is still on a temporary password. */
export function RequirePasswordChange() {
    return (
        <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
            <Card className="w-full max-w-md">
                <CardHeader>
                    <CardTitle className="text-lg">Set a new password</CardTitle>
                    <CardDescription>
                        You are using a temporary password. Choose a new one to continue; you will then sign in again.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <ChangePasswordForm />
                </CardContent>
            </Card>
        </main>
    );
}
