"use client";

import { Loader2Icon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BalanceOverview } from "@/features/leave/components/balance-overview";
import { LeaveTypesAdmin } from "@/features/leave/components/leave-types-admin";
import { useCarryForward } from "@/features/leave/hooks/use-leave";

type LeaveAdminProps = {
    canManageTypes: boolean;
    canOverride: boolean;
    currentYear: number;
};

export function LeaveAdmin({ canManageTypes, canOverride, currentYear }: LeaveAdminProps) {
    const defaultTab = canManageTypes ? "types" : "balances";
    return (
        <Tabs defaultValue={defaultTab} className="space-y-4">
            <TabsList>
                {canManageTypes ? <TabsTrigger value="types">Leave types</TabsTrigger> : null}
                <TabsTrigger value="balances">Balances</TabsTrigger>
                {canOverride ? <TabsTrigger value="carry">Year-end</TabsTrigger> : null}
            </TabsList>
            {canManageTypes ? (
                <TabsContent value="types">
                    <LeaveTypesAdmin />
                </TabsContent>
            ) : null}
            <TabsContent value="balances">
                <BalanceOverview currentYear={currentYear} canManage={canOverride} />
            </TabsContent>
            {canOverride ? (
                <TabsContent value="carry">
                    <CarryForward currentYear={currentYear} />
                </TabsContent>
            ) : null}
        </Tabs>
    );
}

/** Moves unused days into the next year, up to each type's limit. Safe to run again. */
function CarryForward({ currentYear }: { currentYear: number }) {
    const [year, setYear] = useState(currentYear);
    const [confirming, setConfirming] = useState(false);
    const carry = useCarryForward();
    const years = [currentYear - 1, currentYear].map((value) => ({ value: String(value), label: String(value) }));

    return (
        <Card>
            <CardHeader>
                <CardTitle>Carry forward unused leave</CardTitle>
                <CardDescription>
                    Unused days move into the next year, up to the limit set on each leave type. Running it again only
                    updates the carried days, so it never counts them twice.
                </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Select value={String(year)} items={years} onValueChange={(value) => setYear(Number(value))}>
                    <SelectTrigger className="w-full sm:w-44" aria-label="Year to carry forward from">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {years.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                                From {item.label} into {Number(item.value) + 1}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Button onClick={() => setConfirming(true)} disabled={carry.isPending}>
                    {carry.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <RefreshCwIcon />}
                    Run carry forward
                </Button>
            </CardContent>

            <AlertDialog open={confirming} onOpenChange={setConfirming}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Carry {year} leave into {year + 1}?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Everyone&apos;s unused days are carried forward now, within each type&apos;s limit. The run
                            is recorded in the audit log.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                carry.mutate(year);
                                setConfirming(false);
                            }}
                        >
                            Carry forward
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    );
}
