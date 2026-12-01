import { redirect } from "next/navigation";
import { requireActor } from "@/server/access-control/guards";

/** Shortcut to the signed-in user's own employee profile. */
export default async function MyProfilePage() {
    const actor = await requireActor();
    // Accounts without an employee record (for example a bootstrap super admin) only have account settings.
    redirect(actor.employeeId ? `/employees/${actor.employeeId}` : "/account");
}
