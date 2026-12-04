/** Company block printed on Geneza digital ID cards (matches the physical card sample). */
export const COMPANY_ID_CARD = {
    legalName: "GENEZA SOLUTIONS PRIVATE LIMITED",
    addressLines: [
        "H.NO.536, FIRST FLOOR, ELDECO UDHYAN II",
        "RAKSHAKHAND SHARDA NAGAR YOJNA, RAEBAREILLY",
        "ROAD, LUCKNOW, UTTAR PRADESH Lucknow 226025",
    ],
} as const;

/** Logo mark embedded in the ID card header when the file exists. */
export const COMPANY_ID_CARD_LOGO_PATH = "public/brand/geneza-logo-light.png";

/** Maximum profile photo size (2 MiB). */
export const MAX_PHOTO_FILE_BYTES = 2 * 1024 * 1024;

export const ALLOWED_PHOTO_CONTENT_TYPES = ["image/jpeg", "image/png"] as const;
export type AllowedPhotoContentType = (typeof ALLOWED_PHOTO_CONTENT_TYPES)[number];
