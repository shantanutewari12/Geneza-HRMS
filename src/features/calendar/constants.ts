export const COMPANY_EVENT_SCOPES = ["COMPANY", "DEPARTMENT"] as const;
export type CompanyEventScope = (typeof COMPANY_EVENT_SCOPES)[number];
export const COMPANY_EVENT_SCOPE_LABELS: Record<CompanyEventScope, string> = {
    COMPANY: "Company-wide",
    DEPARTMENT: "Department",
};
