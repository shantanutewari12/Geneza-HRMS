import type { Metadata } from "next";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { ROLE_LABELS } from "@/features/auth/constants";
import { requireActor } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
    const actor = await requireActor();

    return (
        <div className="mx-auto w-full max-w-2xl space-y-4">
            <Card>
                <CardContent className="flex items-center gap-4">
                    <UserAvatar name={actor.name} size="lg" />
                    <div className="min-w-0 space-y-1">
                        <p className="truncate font-medium">{actor.name}</p>
                        <p className="truncate text-sm text-muted-foreground">{actor.email}</p>
                        <div className="flex flex-wrap gap-1">
                            {actor.roles.map((role) => (
                                <Badge key={role} variant="outline">
                                    {ROLE_LABELS[role]}
                                </Badge>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Change password</CardTitle>
                    <CardDescription>You will be signed out of all devices after changing it.</CardDescription>
                </CardHeader>
                <CardContent>
                    <ChangePasswordForm />
                </CardContent>
            </Card>
        </div>
    );
}
