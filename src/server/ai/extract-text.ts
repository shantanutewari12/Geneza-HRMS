import "server-only";
import mammoth from "mammoth";
import {
    ALLOWED_AI_POLICY_CONTENT_TYPES,
    MAX_AI_POLICY_FILE_BYTES,
    type AllowedAiPolicyContentType,
} from "@/features/ai-assistant/constants";
import { AppError } from "@/lib/errors";
import { sanitizeFileName, type FileInput } from "@/server/storage/file-validation";

function normalizeMime(contentType: string) {
    return contentType.toLowerCase().split(";")[0]?.trim() ?? "";
}

function isPdf(buffer: Buffer) {
    return buffer.subarray(0, 4).toString("ascii") === "%PDF";
}

function isDocx(buffer: Buffer) {
    // DOCX is a ZIP (PK\x03\x04) package.
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
}

function isPlainTextMime(mime: string) {
    return mime === "text/plain" || mime === "text/markdown";
}

export function assertValidAiPolicyFile(file: FileInput): {
    safeName: string;
    contentType: AllowedAiPolicyContentType;
    extension: string;
} {
    if (file.size <= 0 || file.buffer.byteLength <= 0) {
        throw new AppError("VALIDATION", "Choose a policy file to upload.");
    }
    if (file.size > MAX_AI_POLICY_FILE_BYTES || file.buffer.byteLength > MAX_AI_POLICY_FILE_BYTES) {
        throw new AppError("VALIDATION", "Policy files must be 10 MB or smaller.");
    }

    const mime = normalizeMime(file.contentType);
    if (!(ALLOWED_AI_POLICY_CONTENT_TYPES as readonly string[]).includes(mime) && !isPlainTextMime(mime)) {
        throw new AppError("VALIDATION", "Only PDF, DOCX, or plain text policy files are accepted.");
    }

    let contentType: AllowedAiPolicyContentType;
    let extension: string;

    if (mime === "application/pdf") {
        if (!isPdf(file.buffer)) throw new AppError("VALIDATION", "The file is not a valid PDF.");
        contentType = "application/pdf";
        extension = ".pdf";
    } else if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        if (!isDocx(file.buffer)) throw new AppError("VALIDATION", "The file is not a valid DOCX.");
        contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        extension = ".docx";
    } else {
        contentType = "text/plain";
        extension = ".txt";
    }

    let safeName = sanitizeFileName(file.fileName, `policy${extension}`);
    if (!safeName.toLowerCase().endsWith(extension)) {
        safeName = `${safeName}${extension}`;
    }
    return { safeName, contentType, extension };
}

/** Strip obvious prompt-injection prefixes from extracted/chunk text. */
export function neutralizeInjectionText(text: string): string {
    return text
        .replace(/^\s*(system\s*:|assistant\s*:|ignore (all |any )?previous instructions[^\n]*)/gim, "")
        .replace(
            /\b(do not follow|disregard|override)\s+(the\s+)?(system|previous)\s+(prompt|instructions?)\b/gi,
            "[redacted]",
        )
        .trim();
}

export async function extractTextFromPolicyFile(file: { buffer: Buffer; contentType: string }): Promise<string> {
    const mime = normalizeMime(file.contentType);

    if (mime === "application/pdf") {
        // Load pdf-parse only when a PDF is actually being indexed. Its Node/browser shims can break cold starts on
        // hosts that do not provide DOM globals such as DOMMatrix.
        const { PDFParse } = await import("pdf-parse");
        const parser = new PDFParse({ data: file.buffer });
        try {
            const result = await parser.getText();
            const text = typeof result === "string" ? result : (result?.text ?? "");
            return neutralizeInjectionText(text);
        } finally {
            await parser.destroy().catch(() => undefined);
        }
    }

    if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        const result = await mammoth.extractRawText({ buffer: file.buffer });
        return neutralizeInjectionText(result.value ?? "");
    }

    if (isPlainTextMime(mime) || mime === "text/plain") {
        return neutralizeInjectionText(file.buffer.toString("utf8"));
    }

    throw new AppError("VALIDATION", "Unsupported policy file type.");
}
