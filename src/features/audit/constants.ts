/** Audited operations. New modules add their actions here so every entry is typed and filterable in the UI. */
export const AUDIT_ACTIONS = [
    "USER_CREATED",
    "ROLES_UPDATED",
    "USER_DEACTIVATED",
    "USER_REACTIVATED",
    "PASSWORD_CHANGED",
    "LOGIN_LOCKED",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
    USER_CREATED: "User created",
    ROLES_UPDATED: "Roles updated",
    USER_DEACTIVATED: "User deactivated",
    USER_REACTIVATED: "User reactivated",
    PASSWORD_CHANGED: "Password changed",
    LOGIN_LOCKED: "Account locked",
};
