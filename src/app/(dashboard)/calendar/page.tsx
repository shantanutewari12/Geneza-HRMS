import type { Metadata } from "next";
import { CompanyCalendar } from "@/features/calendar/components/company-calendar";
import { istDateKey } from "@/features/attendance/utils/ist";
import { requireActor } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Company calendar" };
export const dynamic = "force-dynamic";

export default async function CalendarPage() {
    const actor = await requireActor();
    const today = istDateKey(new Date());
    const initialMonth = today.slice(0, 7);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Company calendar</h1>
                <p className="text-sm text-muted-foreground">Holidays and company events for your organisation.</p>
            </div>
            <CompanyCalendar
                initialMonth={initialMonth}
                today={today}
                canManage={actor.permissions.has("calendar:manage")}
            />
        </div>
    );
}
