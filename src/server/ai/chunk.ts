import { CHUNK_OVERLAP_CHARS, CHUNK_TARGET_CHARS } from "@/features/ai-assistant/constants";
import { neutralizeInjectionText } from "@/server/ai/extract-text";

export type TextChunk = {
    chunkIndex: number;
    content: string;
    heading: string | null;
    tokenEstimate: number;
};

const HEADING_RE = /^(#{1,6}\s+.+|[A-Z][A-Z0-9 /&-]{8,}|.+\n[=-]{3,})$/m;

function estimateTokens(text: string) {
    return Math.max(1, Math.ceil(text.length / 4));
}

function detectHeading(block: string): string | null {
    const firstLine =
        block
            .split("\n")
            .find((line) => line.trim().length > 0)
            ?.trim() ?? "";
    if (!firstLine) return null;
    if (/^#{1,6}\s+/.test(firstLine))
        return firstLine
            .replace(/^#{1,6}\s+/, "")
            .trim()
            .slice(0, 160);
    if (/^[A-Z][A-Z0-9 /&-]{8,}$/.test(firstLine)) return firstLine.slice(0, 160);
    return null;
}

/**
 * Split policy text into overlapping character windows (~500–800 chars, ~100 overlap).
 * Preserves a heading hint when the window starts near a detectable heading line.
 */
export function chunkPolicyText(
    rawText: string,
    opts: { targetChars?: number; overlapChars?: number } = {},
): TextChunk[] {
    const target = opts.targetChars ?? CHUNK_TARGET_CHARS;
    const overlap = opts.overlapChars ?? CHUNK_OVERLAP_CHARS;
    const text = neutralizeInjectionText(rawText)
        .replace(/\r\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    if (!text) return [];

    // Prefer splitting on paragraph boundaries, then window with overlap.
    const paragraphs = text
        .split(/\n{2,}/)
        .map((part) => part.trim())
        .filter(Boolean);
    const joined = paragraphs.join("\n\n");

    const chunks: TextChunk[] = [];
    let start = 0;
    let index = 0;
    let lastHeading: string | null = null;

    while (start < joined.length) {
        let end = Math.min(start + target, joined.length);
        if (end < joined.length) {
            const slice = joined.slice(start, end);
            const breakAt = Math.max(slice.lastIndexOf("\n\n"), slice.lastIndexOf(". "), slice.lastIndexOf(" "));
            if (breakAt > target * 0.4) end = start + breakAt + (joined[start + breakAt] === "." ? 1 : 0);
        }

        const content = joined.slice(start, end).trim();
        if (content) {
            const detected: string | null = detectHeading(content);
            let heading: string | null = detected ?? lastHeading;
            if (heading) lastHeading = heading;
            // Keep heading detection from full doc markers for later windows.
            const headingMatch = content.match(HEADING_RE);
            if (headingMatch?.[0]) {
                const fromMarker =
                    headingMatch[0]
                        .replace(/^#{1,6}\s+/, "")
                        .split("\n")[0]
                        ?.trim()
                        .slice(0, 160) ?? null;
                if (fromMarker) {
                    lastHeading = fromMarker;
                    heading = detected ?? fromMarker;
                }
            }
            chunks.push({
                chunkIndex: index,
                content,
                heading,
                tokenEstimate: estimateTokens(content),
            });
            index += 1;
        }

        if (end >= joined.length) break;
        start = Math.max(end - overlap, start + 1);
    }

    return chunks;
}
