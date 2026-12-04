export const PAYROLL_PERIOD_STATUSES = ["OPEN", "CLOSED"] as const;
export type PayrollPeriodStatus = (typeof PAYROLL_PERIOD_STATUSES)[number];
export const PAYROLL_PERIOD_STATUS_LABELS: Record<PayrollPeriodStatus, string> = {
    OPEN: "Open",
    CLOSED: "Closed",
};

export const PAYSLIP_STATUSES = ["DRAFT", "PUBLISHED"] as const;
export type PayslipStatus = (typeof PAYSLIP_STATUSES)[number];
export const PAYSLIP_STATUS_LABELS: Record<PayslipStatus, string> = {
    DRAFT: "Draft",
    PUBLISHED: "Published",
};

/** Default currency for payslip amounts. No FX conversion. */
export const DEFAULT_PAYSLIP_CURRENCY = "INR";

/** Maximum payslip PDF size (5 MiB). */
export const MAX_PAYSLIP_FILE_BYTES = 5 * 1024 * 1024;

export const PAYSLIP_CONTENT_TYPE = "application/pdf";

/** Company block printed on Geneza-format payslip PDFs. */
export const COMPANY_PAYSLIP_HEADER = {
    legalName: "GENEZA SOLUTIONS PRIVATE LIMITED",
    addressLines: [
        "H.NO.536, FIRST FLOOR, ELDECO UDHYAN II",
        "RAKSHAKHAND SHARDA NAGAR YOJNA,",
        "RAEBAREILLY ROAD, LUCKNOW, UTTAR PRADESH",
    ],
    cityStatePincode: "Lucknow / UTTAR PRADESH / Pincode:226025",
    cin: "U74999DL2017PTC317722",
    contact: "+91-9811510510",
    website: "www.geneza.in",
    defaultLocation: "Lucknow",
    defaultTaxRegime: "New Tax Regime",
    footer: "This is Computer Generated Pay Slip",
} as const;

/** Optional logo mark embedded in the payslip header when the file exists. */
export const COMPANY_PAYSLIP_LOGO_PATH = "public/brand/geneza-icon-light.png";
