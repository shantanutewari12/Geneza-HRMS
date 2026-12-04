export const DOCUMENT_CATEGORIES = ["ID_PROOF", "ADDRESS_PROOF", "EDUCATION", "EXPERIENCE", "OTHER"] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
    ID_PROOF: "ID proof",
    ADDRESS_PROOF: "Address proof",
    EDUCATION: "Education",
    EXPERIENCE: "Experience",
    OTHER: "Other",
};

/** Maximum employee document size (5 MiB). */
export const MAX_DOCUMENT_FILE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_DOCUMENT_CONTENT_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export type AllowedDocumentContentType = (typeof ALLOWED_DOCUMENT_CONTENT_TYPES)[number];
