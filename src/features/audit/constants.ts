/** Audited operations. New modules add their actions here so every entry is typed and filterable in the UI. */
export const AUDIT_ACTIONS = [
    "USER_CREATED",
    "ROLES_UPDATED",
    "USER_DEACTIVATED",
    "USER_REACTIVATED",
    "PASSWORD_CHANGED",
    "LOGIN_LOCKED",
    "EMPLOYEE_CREATED",
    "EMPLOYEE_UPDATED",
    "EMPLOYEE_STATUS_CHANGED",
    "ONBOARDING_TASK_UPDATED",
    "DEPARTMENT_CREATED",
    "DEPARTMENT_UPDATED",
    "DESIGNATION_CREATED",
    "DESIGNATION_UPDATED",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
    USER_CREATED: "User created",
    ROLES_UPDATED: "Roles updated",
    USER_DEACTIVATED: "User deactivated",
    USER_REACTIVATED: "User reactivated",
    PASSWORD_CHANGED: "Password changed",
    LOGIN_LOCKED: "Account locked",
    EMPLOYEE_CREATED: "Employee created",
    EMPLOYEE_UPDATED: "Employee updated",
    EMPLOYEE_STATUS_CHANGED: "Employee status changed",
    ONBOARDING_TASK_UPDATED: "Onboarding task updated",
    DEPARTMENT_CREATED: "Department created",
    DEPARTMENT_UPDATED: "Department updated",
    DESIGNATION_CREATED: "Designation created",
    DESIGNATION_UPDATED: "Designation updated",
};
