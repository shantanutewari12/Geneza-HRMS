"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { useForm } from "react-hook-form";
import { TextField } from "@/components/layout/form-fields";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { useRequestCorrection } from "@/features/attendance/hooks/use-attendance";
import {
    requestCorrectionSchema,
    type RequestCorrectionData,
    type RequestCorrectionInput,
} from "@/features/attendance/schemas";

type CorrectionDialogProps = {
    open: boolean;
    onClose: () => void;
    /** Pre-selected day ("YYYY-MM-DD"), e.g. the day clicked in the calendar. */
    workDate?: string;
};

export function CorrectionRequestDialog({ open, onClose, workDate }: CorrectionDialogProps) {
    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent>
                {open ? <CorrectionForm key={workDate ?? "new"} workDate={workDate} onClose={onClose} /> : null}
            </DialogContent>
        </Dialog>
    );
}

function CorrectionForm({ workDate, onClose }: { workDate?: string; onClose: () => void }) {
    const request = useRequestCorrection();
    const form = useForm<RequestCorrectionInput, unknown, RequestCorrectionData>({
        resolver: zodResolver(requestCorrectionSchema),
        defaultValues: { workDate: workDate ?? "", clockInTime: "09:30", clockOutTime: "18:30", reason: "" },
    });

    function onSubmit(values: RequestCorrectionData) {
        request.mutate(values, { onSuccess: onClose });
    }

    return (
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
            <DialogHeader>
                <DialogTitle>Request an attendance correction</DialogTitle>
                <DialogDescription>
                    Tell HR what your day really looked like. Times are India Standard Time. Your current punches for
                    that day are replaced only if HR approves.
                </DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-4">
                <TextField control={form.control} name="workDate" label="Day" type="date" />
                <div className="grid grid-cols-2 gap-4">
                    <TextField control={form.control} name="clockInTime" label="Clock in" type="time" />
                    <TextField control={form.control} name="clockOutTime" label="Clock out" type="time" />
                </div>
                <TextField
                    control={form.control}
                    name="reason"
                    label="Reason"
                    multiline
                    placeholder="For example: forgot to clock out, was working from the client site"
                />
            </FieldGroup>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={request.isPending}>
                    Cancel
                </Button>
                <Button type="submit" disabled={request.isPending}>
                    {request.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                    Send request
                </Button>
            </DialogFooter>
        </form>
    );
}
