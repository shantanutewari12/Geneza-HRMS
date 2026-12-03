import { redirect } from "next/navigation";

/** Legacy plural route — keep as an alias to the singular timesheet flow. */
export default function LegacyTimesheetsPage() {
    redirect("/timesheet");
}
