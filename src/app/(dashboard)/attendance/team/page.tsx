import { redirect } from "next/navigation";

/** Merged into the single Attendance hub at /attendance?tab=report. */
export default function TeamAttendanceRedirectPage() {
    redirect("/attendance?tab=report");
}
