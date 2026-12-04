import "server-only";
import { AppError } from "@/lib/errors";

export type FileInput = {
    buffer: Buffer;
    fileName: string;
    contentType: string;
    size: number;
};

function normalizeMime(contentType: string) {
    return contentType.toLowerCase().split(";")[0]?.trim() ?? "";
}

function isJpeg(buffer: Buffer) {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

function isPng(buffer: Buffer) {
    return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
    );
}

function isPdf(buffer: Buffer) {
    return buffer.subarray(0, 4).toString("ascii") === "%PDF";
}

export function sanitizeFileName(fileName: string, fallback: string) {
    const safe = fileName
        .trim()
        .replace(/[^\w.\- ()[\]]+/g, "_")
        .slice(0, 180);
    return safe || fallback;
}

/** Validates JPEG/PNG magic bytes + MIME + size for employee photos. */
export function assertValidImageFile(
    file: FileInput,
    opts: { maxBytes: number; allowedMimes: readonly string[] },
): { safeName: string; contentType: "image/jpeg" | "image/png" } {
    if (file.size <= 0 || file.buffer.byteLength <= 0) {
        throw new AppError("VALIDATION", "Choose an image file to upload.");
    }
    if (file.size > opts.maxBytes || file.buffer.byteLength > opts.maxBytes) {
        throw new AppError("VALIDATION", `Images must be ${Math.round(opts.maxBytes / (1024 * 1024))} MB or smaller.`);
    }
    const mime = normalizeMime(file.contentType);
    if (!opts.allowedMimes.includes(mime)) {
        throw new AppError("VALIDATION", "Only JPEG or PNG images are accepted.");
    }
    const jpeg = isJpeg(file.buffer);
    const png = isPng(file.buffer);
    if (!jpeg && !png) {
        throw new AppError("VALIDATION", "The file is not a valid JPEG or PNG image.");
    }
    if (mime === "image/jpeg" && !jpeg) {
        throw new AppError("VALIDATION", "The file content does not match a JPEG image.");
    }
    if (mime === "image/png" && !png) {
        throw new AppError("VALIDATION", "The file content does not match a PNG image.");
    }
    const contentType = jpeg ? "image/jpeg" : "image/png";
    const ext = jpeg ? ".jpg" : ".png";
    let safeName = sanitizeFileName(file.fileName, `photo${ext}`);
    if (!/\.(jpe?g|png)$/i.test(safeName)) {
        safeName = `${safeName}${ext}`;
    }
    return { safeName, contentType };
}

/** Validates PDF/JPEG/PNG magic bytes + MIME + size for employee documents. */
export function assertValidDocumentFile(
    file: FileInput,
    opts: { maxBytes: number; allowedMimes: readonly string[] },
): { safeName: string; contentType: string; extension: string } {
    if (file.size <= 0 || file.buffer.byteLength <= 0) {
        throw new AppError("VALIDATION", "Choose a file to upload.");
    }
    if (file.size > opts.maxBytes || file.buffer.byteLength > opts.maxBytes) {
        throw new AppError(
            "VALIDATION",
            `Documents must be ${Math.round(opts.maxBytes / (1024 * 1024))} MB or smaller.`,
        );
    }
    const mime = normalizeMime(file.contentType);
    if (!opts.allowedMimes.includes(mime)) {
        throw new AppError("VALIDATION", "Only PDF, JPEG, or PNG files are accepted.");
    }

    let contentType: string;
    let extension: string;
    if (mime === "application/pdf") {
        if (!isPdf(file.buffer)) throw new AppError("VALIDATION", "The file is not a valid PDF.");
        contentType = "application/pdf";
        extension = ".pdf";
    } else if (mime === "image/jpeg") {
        if (!isJpeg(file.buffer)) throw new AppError("VALIDATION", "The file is not a valid JPEG image.");
        contentType = "image/jpeg";
        extension = ".jpg";
    } else {
        if (!isPng(file.buffer)) throw new AppError("VALIDATION", "The file is not a valid PNG image.");
        contentType = "image/png";
        extension = ".png";
    }

    let safeName = sanitizeFileName(file.fileName, `document${extension}`);
    if (!safeName.toLowerCase().endsWith(extension) && !(extension === ".jpg" && /\.jpeg$/i.test(safeName))) {
        safeName = `${safeName}${extension}`;
    }
    return { safeName, contentType, extension };
}

/** Decode a base64 payload from a server action (optionally data-URL prefixed). */
export function decodeBase64File(base64: string): Buffer {
    const raw = base64.includes(",") ? (base64.split(",").pop() ?? "") : base64;
    try {
        const buffer = Buffer.from(raw, "base64");
        if (buffer.byteLength === 0) throw new Error("empty");
        return buffer;
    } catch {
        throw new AppError("VALIDATION", "The uploaded file could not be read.");
    }
}
