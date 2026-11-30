"use client";

import { Loader2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldSet } from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BASE_ROLE, ROLE_DESCRIPTIONS, ROLE_LABELS, USER_ROLES, type UserRole } from "@/features/auth/constants";
import { useUpdateUserRoles } from "@/features/auth/hooks/use-users";

type ManageAccessSheetProps = {
    user: { id: string; name: string; email: string; roles: UserRole[] } | null;
    onClose: () => void;
};

export function ManageAccessSheet({ user, onClose }: ManageAccessSheetProps) {
    return (
        <Sheet open={user !== null} onOpenChange={(open) => !open && onClose()}>
            <SheetContent>
                {/* Keyed by user so the draft selection resets whenever a different user is opened. */}
                {user ? <AccessForm key={user.id} user={user} onClose={onClose} /> : null}
            </SheetContent>
        </Sheet>
    );
}

function AccessForm({ user, onClose }: { user: NonNullable<ManageAccessSheetProps["user"]>; onClose: () => void }) {
    const [selected, setSelected] = useState<Set<UserRole>>(new Set([BASE_ROLE, ...user.roles]));
    const mutation = useUpdateUserRoles();

    function toggle(role: UserRole, checked: boolean) {
        setSelected((previous) => {
            const next = new Set(previous);
            if (checked) next.add(role);
            else next.delete(role);
            return next;
        });
    }

    function save() {
        mutation.mutate(
            { userId: user.id, roles: USER_ROLES.filter((role) => selected.has(role)) },
            { onSuccess: onClose },
        );
    }

    return (
        <>
            <SheetHeader>
                <SheetTitle>Manage access</SheetTitle>
                <SheetDescription>
                    {user.name} · {user.email}
                </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-4">
                <FieldSet>
                    <FieldGroup className="gap-4">
                        {USER_ROLES.map((role) => {
                            const isBase = role === BASE_ROLE;
                            return (
                                <Field key={role} orientation="horizontal">
                                    <Checkbox
                                        id={`role-${role}`}
                                        checked={selected.has(role)}
                                        disabled={isBase || mutation.isPending}
                                        onCheckedChange={(checked) => toggle(role, checked)}
                                    />
                                    <FieldContent>
                                        <FieldLabel htmlFor={`role-${role}`}>{ROLE_LABELS[role]}</FieldLabel>
                                        <FieldDescription>
                                            {isBase ? "Held by every account." : ROLE_DESCRIPTIONS[role]}
                                        </FieldDescription>
                                    </FieldContent>
                                </Field>
                            );
                        })}
                    </FieldGroup>
                </FieldSet>
            </div>
            <SheetFooter>
                <Button onClick={save} disabled={mutation.isPending}>
                    {mutation.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    Save changes
                </Button>
                <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
                    Cancel
                </Button>
            </SheetFooter>
        </>
    );
}
