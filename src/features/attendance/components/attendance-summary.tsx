import { AlarmClockIcon, CalendarCheck2Icon, CalendarClockIcon, ClockIcon, UserXIcon } from "lucide-react";
import { DataCard } from "@/components/layout/data-card";
import { formatMinutes, type AttendanceSummary as Summary } from "@/features/attendance/utils/attendance-rules";

type AttendanceSummaryProps = {
    summary: Summary | undefined;
    isLoading: boolean;
};

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Present, absent, half days, late arrivals and average hours for the month shown. */
export function AttendanceSummary({ summary, isLoading }: AttendanceSummaryProps) {
    return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 xl:grid-cols-5">
            <DataCard
                className="sm:col-span-2 xl:col-span-1"
                title="Present"
                icon={CalendarCheck2Icon}
                iconClassName="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                value={summary ? String(summary.presentEquivalent) : "–"}
                description={summary ? `of ${plural(summary.workingDays, "working day")} so far` : undefined}
                isLoading={isLoading}
            />
            <DataCard
                className="sm:col-span-2 xl:col-span-1"
                title="Absent"
                icon={UserXIcon}
                iconClassName="bg-destructive/10 text-destructive"
                value={summary?.absent ?? "–"}
                description={summary ? `${summary.incomplete} missing a clock out` : undefined}
                isLoading={isLoading}
            />
            <DataCard
                className="sm:col-span-2 xl:col-span-1"
                title="Half days"
                icon={CalendarClockIcon}
                iconClassName="bg-amber-500/10 text-amber-600 dark:text-amber-400"
                value={summary?.halfDay ?? "–"}
                description={summary ? `${plural(summary.earlyDepartures, "early departure")}` : undefined}
                isLoading={isLoading}
            />
            <DataCard
                className="sm:col-span-3 xl:col-span-1"
                title="Late arrivals"
                icon={AlarmClockIcon}
                iconClassName="bg-orange-500/10 text-orange-600 dark:text-orange-400"
                value={summary?.late ?? "–"}
                description="After the grace period"
                isLoading={isLoading}
            />
            <DataCard
                className="col-span-2 sm:col-span-3 xl:col-span-1"
                title="Avg. working hours"
                icon={ClockIcon}
                iconClassName="bg-violet-500/10 text-violet-600 dark:text-violet-400"
                value={summary ? formatMinutes(summary.averageWorkedMinutes) : "–"}
                description={summary ? `${formatMinutes(summary.workedMinutes)} in total` : undefined}
                isLoading={isLoading}
            />
        </div>
    );
}
