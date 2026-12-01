"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

export type IssuedCredentials = { name: string; email: string; password: string };

/** Shows a new account's temporary password exactly once. It is not stored anywhere and cannot be shown again. */
export function CredentialsDialog({
    credentials,
    onClose,
}: {
    credentials: IssuedCredentials | null;
    onClose: () => void;
}) {
    const [copied, setCopied] = useState(false);

    async function copy() {
        if (!credentials) return;
        try {
            await navigator.clipboard.writeText(
                `Email: ${credentials.email}\nTemporary password: ${credentials.password}`,
            );
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error("Could not copy. Select the password and copy it manually.");
        }
    }

    return (
        <Dialog open={credentials !== null} onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Sign-in details for {credentials?.name}</DialogTitle>
                    <DialogDescription>
                        Share these securely. The password is shown only now and must be changed at first sign-in.
                    </DialogDescription>
                </DialogHeader>
                <dl className="space-y-3 rounded-lg border bg-muted/50 p-3 text-sm">
                    <div>
                        <dt className="text-xs text-muted-foreground">Email (username)</dt>
                        <dd className="font-medium break-all">{credentials?.email}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-muted-foreground">Temporary password</dt>
                        <dd className="font-mono font-medium break-all select-all">{credentials?.password}</dd>
                    </div>
                </dl>
                <DialogFooter>
                    <Button variant="outline" onClick={() => void copy()}>
                        {copied ? <CheckIcon /> : <CopyIcon />}
                        {copied ? "Copied" : "Copy"}
                    </Button>
                    <Button onClick={onClose}>Done</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
