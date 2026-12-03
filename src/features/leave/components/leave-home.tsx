"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LeaveBalances } from "@/features/leave/components/balance-cards";
import { LeaveCalendar } from "@/features/leave/components/leave-calendar";
import { MyLeaves } from "@/features/leave/components/my-leaves";

/** The signed-in employee's leave: balances, their requests, and the team calendar. */
export function LeaveHome({ today }: { today: string }) {
    return (
        <div className="space-y-4">
            <LeaveBalances />
            <Tabs defaultValue="requests" className="space-y-4">
                <TabsList>
                    <TabsTrigger value="requests">My requests</TabsTrigger>
                    <TabsTrigger value="calendar">Leave calendar</TabsTrigger>
                </TabsList>
                <TabsContent value="requests">
                    <MyLeaves today={today} />
                </TabsContent>
                <TabsContent value="calendar">
                    <LeaveCalendar initialMonth={today.slice(0, 7)} today={today} canApply />
                </TabsContent>
            </Tabs>
        </div>
    );
}
