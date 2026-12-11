"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { AttendanceCalendar } from "@/features/attendance/components/attendance-calendar";
import { MonthlyAttendanceReport } from "@/features/attendance/components/monthly-attendance-report";
import { MyCorrections } from "@/features/attendance/components/my-corrections";
import { cn } from "@/lib/utils";

const TABS = [
    { id: "mine", label: "My attendance" },
    { id: "report", label: "Report" },
] as const;

type TabId = (typeof TABS)[number]["id"];

type AttendanceHubProps = {
    today: string;
    currentMonth: string;
    hasEmployeeRecord: boolean;
    /** When false, only the Report tab is available (unusual; most callers have self view). */
    showMine: boolean;
    defaultTab: TabId;
};

export function AttendanceHub({ today, currentMonth, hasEmployeeRecord, showMine, defaultTab }: AttendanceHubProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const raw = searchParams.get("tab");
    const tab: TabId =
        raw === "report" ? "report" : raw === "mine" && showMine ? "mine" : showMine ? defaultTab : "report";

    const setTab = useCallback(
        (next: TabId) => {
            const params = new URLSearchParams(searchParams.toString());
            params.set("tab", next);
            router.replace(`/attendance?${params.toString()}`, { scroll: false });
        },
        [router, searchParams],
    );

    const visibleTabs = TABS.filter((item) => item.id !== "mine" || showMine);

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold tracking-tight">Attendance</h1>
                    <p className="text-sm text-muted-foreground">
                        Your calendar, corrections, and the monthly attendance report — in one place.
                    </p>
                </div>
                <div
                    role="tablist"
                    aria-label="Attendance views"
                    className="flex w-full rounded-full bg-muted p-1 sm:inline-flex sm:w-auto"
                >
                    {visibleTabs.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={tab === item.id}
                            className={cn(
                                "flex-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors sm:flex-none",
                                tab === item.id
                                    ? "bg-background text-foreground shadow-sm"
                                    : "text-muted-foreground hover:text-foreground",
                            )}
                            onClick={() => setTab(item.id)}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>

            {tab === "mine" ? (
                hasEmployeeRecord ? (
                    <div className="space-y-4">
                        <AttendanceCalendar initialMonth={currentMonth} today={today} />
                        <MyCorrections />
                    </div>
                ) : (
                    <p className="rounded-lg border p-6 text-sm text-muted-foreground">
                        Your account is not linked to an employee record, so there is no personal attendance to show.
                        Ask HR to link it. You can still open the Report tab if you have team access.
                    </p>
                )
            ) : (
                <MonthlyAttendanceReport today={today} currentMonth={currentMonth} embedded />
            )}
        </div>
    );
}
