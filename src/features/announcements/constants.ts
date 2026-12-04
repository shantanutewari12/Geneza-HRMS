export const ANNOUNCEMENT_SCOPES = ["COMPANY", "DEPARTMENT"] as const;
export type AnnouncementScope = (typeof ANNOUNCEMENT_SCOPES)[number];
export const ANNOUNCEMENT_SCOPE_LABELS: Record<AnnouncementScope, string> = {
    COMPANY: "Company-wide",
    DEPARTMENT: "Department",
};
