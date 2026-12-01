export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
    FULL_TIME: "Full time",
    PART_TIME: "Part time",
    CONTRACT: "Contract",
    INTERN: "Intern",
};

/** ONBOARDING -> ACTIVE (checklist done) -> ON_NOTICE -> EXITED. */
export const EMPLOYEE_STATUSES = ["ONBOARDING", "ACTIVE", "ON_NOTICE", "EXITED"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];
export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatus, string> = {
    ONBOARDING: "Onboarding",
    ACTIVE: "Active",
    ON_NOTICE: "On notice",
    EXITED: "Exited",
};

export const GENDERS = ["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"] as const;
export type Gender = (typeof GENDERS)[number];
export const GENDER_LABELS: Record<Gender, string> = {
    MALE: "Male",
    FEMALE: "Female",
    OTHER: "Other",
    PREFER_NOT_TO_SAY: "Prefer not to say",
};

export const ONBOARDING_TASK_STATUSES = ["PENDING", "COMPLETED"] as const;
export type OnboardingTaskStatus = (typeof ONBOARDING_TASK_STATUSES)[number];

/** Joining checklist created for every new employee. HR can complete or reopen each item. */
export const DEFAULT_ONBOARDING_TASKS = [
    "Collect joining documents",
    "HR document verification",
    "Create company email and system accounts",
    "Assign laptop and assets",
    "Orientation and policy walkthrough",
    "Introduce buddy and team",
] as const;

export const EMPLOYEE_CODE_PREFIX = "GS";

/** 1 -> "GS-0001". Grows past four digits instead of truncating. */
export function formatEmployeeCode(sequence: number): string {
    return `${EMPLOYEE_CODE_PREFIX}-${String(sequence).padStart(4, "0")}`;
}

export function getEmployeeFullName(employee: { firstName: string; lastName: string | null }): string {
    return [employee.firstName, employee.lastName].filter(Boolean).join(" ");
}
