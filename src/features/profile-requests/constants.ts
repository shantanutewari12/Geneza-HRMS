export const PROFILE_CHANGE_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type ProfileChangeStatus = (typeof PROFILE_CHANGE_STATUSES)[number];
export const PROFILE_CHANGE_STATUS_LABELS: Record<ProfileChangeStatus, string> = {
    PENDING: "Pending",
    APPROVED: "Approved",
    REJECTED: "Rejected",
    CANCELLED: "Cancelled",
};

/** Fields an employee may request to change (HR-controlled; applied only on approval). */
export const PROFILE_CHANGEABLE_FIELDS = [
    "phone",
    "personalEmail",
    "addressLine",
    "city",
    "state",
    "postalCode",
    "emergencyContactName",
    "emergencyContactPhone",
    "emergencyContactRelation",
] as const;
export type ProfileChangeableField = (typeof PROFILE_CHANGEABLE_FIELDS)[number];

export const PROFILE_CHANGEABLE_FIELD_LABELS: Record<ProfileChangeableField, string> = {
    phone: "Phone",
    personalEmail: "Personal email",
    addressLine: "Address",
    city: "City",
    state: "State",
    postalCode: "Postal code",
    emergencyContactName: "Emergency contact name",
    emergencyContactPhone: "Emergency contact phone",
    emergencyContactRelation: "Emergency contact relation",
};
