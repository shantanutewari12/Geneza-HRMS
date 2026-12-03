"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BalanceOverview } from "@/features/leave/components/balance-overview";
import { LeaveApprovals } from "@/features/leave/components/leave-approvals";

type TeamLeaveProps = {
    canApprove: boolean;
    canViewTeam: boolean;
    currentYear: number;
};

/** For managers, team leads and HR: requests waiting for a decision, and everyone's balances. */
export function TeamLeave({ canApprove, canViewTeam, currentYear }: TeamLeaveProps) {
    const defaultTab = canApprove ? "approvals" : "balances";
    return (
        <Tabs defaultValue={defaultTab} className="space-y-4">
            <TabsList>
                {canApprove ? <TabsTrigger value="approvals">Approvals</TabsTrigger> : null}
                {canViewTeam ? <TabsTrigger value="balances">Team balances</TabsTrigger> : null}
            </TabsList>
            {canApprove ? (
                <TabsContent value="approvals">
                    <LeaveApprovals />
                </TabsContent>
            ) : null}
            {canViewTeam ? (
                <TabsContent value="balances">
                    <BalanceOverview currentYear={currentYear} canManage={false} />
                </TabsContent>
            ) : null}
        </Tabs>
    );
}
