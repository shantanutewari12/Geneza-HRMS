/**
 * Central TanStack Query key registry.
 *
 * Every feature gets the same three builders:
 *  - all():          root key, used to invalidate everything for a feature
 *  - withFilter(f):  list queries scoped by filter/pagination
 *  - detail(id):     single-entity queries
 */
export function createQueryKeys<TName extends string>(name: TName) {
    return {
        all: () => [name] as const,
        withFilter: <TFilter extends object>(filter: TFilter) => [name, "list", filter] as const,
        detail: (id: string) => [name, "detail", id] as const,
    };
}

export const queryKeys = {
    auth: createQueryKeys("auth"),
    users: createQueryKeys("users"),
    auditLogs: createQueryKeys("audit-logs"),
    employees: createQueryKeys("employees"),
    departments: createQueryKeys("departments"),
    designations: createQueryKeys("designations"),
    orgChart: createQueryKeys("org-chart"),
    employeeOptions: createQueryKeys("employee-options"),
    attendance: createQueryKeys("attendance"),
    leaves: createQueryKeys("leaves"),
    timesheets: createQueryKeys("timesheets"),
    timesheetGroups: createQueryKeys("timesheet-groups"),
    payroll: createQueryKeys("payroll"),
    announcements: createQueryKeys("announcements"),
    idCard: createQueryKeys("id-card"),
    documents: createQueryKeys("documents"),
    profileRequests: createQueryKeys("profile-requests"),
    calendar: createQueryKeys("calendar"),
    onboarding: createQueryKeys("onboarding"),
    helpdesk: createQueryKeys("helpdesk"),
    assets: createQueryKeys("assets"),
    performance: createQueryKeys("performance"),
    offboarding: createQueryKeys("offboarding"),
    reports: createQueryKeys("reports"),
    aiAssistant: createQueryKeys("ai-assistant"),
};
