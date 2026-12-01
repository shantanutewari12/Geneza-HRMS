import type { Metadata } from "next";
import { EmployeeDirectory } from "@/features/employees/components/employee-directory";
import { requirePagePermission } from "@/server/access-control/guards";

export const metadata: Metadata = { title: "Employees" };

export default async function EmployeesPage() {
    const actor = await requirePagePermission("directory:view");
    const has = (permission: Parameters<typeof actor.permissions.has>[0]) => actor.permissions.has(permission);
    const seesEveryone = has("employee:view:all");

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight">Employees</h1>
                <p className="text-sm text-muted-foreground">
                    Company directory. You can open the profiles of people you manage, lead or are responsible for.
                </p>
            </div>
            <EmployeeDirectory
                canManage={has("employee:manage")}
                canFilterAccessible={!seesEveryone && (has("employee:view:team") || has("employee:view:department"))}
            />
        </div>
    );
}
