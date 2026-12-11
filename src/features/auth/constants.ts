/** Single source of truth for roles. Imported by the Drizzle schema, access control and the UI. */
export const USER_ROLES = ["SUPER_ADMIN", "HR", "PAYROLL_ADMIN", "CTO", "MANAGER", "TEAM_LEAD", "EMPLOYEE"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
    SUPER_ADMIN: "Super admin",
    HR: "HR",
    PAYROLL_ADMIN: "Payroll admin",
    CTO: "CTO",
    MANAGER: "HOD / Manager",
    TEAM_LEAD: "Team lead",
    EMPLOYEE: "Employee",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
    SUPER_ADMIN: "System configuration and access management",
    HR: "Employee records, onboarding, leave and attendance administration",
    PAYROLL_ADMIN: "Payroll processing and salary slip publishing",
    CTO: "Company-wide visibility and approvals for direct reports",
    MANAGER: "Team and department oversight, reports and approvals",
    TEAM_LEAD: "Delegated team workflows and limited approvals",
    EMPLOYEE: "Personal self-service",
};

/** Every account is an employee; this role is always held and cannot be revoked. */
export const BASE_ROLE: UserRole = "EMPLOYEE";

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;
/** Localhost/dev skips lockouts entirely (see authentication.ts). Production keeps the values above. */
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;
