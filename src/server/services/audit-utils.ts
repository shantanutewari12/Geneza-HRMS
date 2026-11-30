const REDACTED = "[REDACTED]";
const SENSITIVE_KEY = /pass(word)?|secret|token|api[-_]?key|hash|authorization|cookie|otp/i;

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** Deep-copies a value to plain JSON, replacing anything under a sensitive-looking key. Never mutates its input. */
export function redactSensitive(value: unknown): JsonValue {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map((item) => redactSensitive(item));
    if (typeof value === "object") {
        const result: Record<string, JsonValue> = {};
        for (const [key, inner] of Object.entries(value)) {
            result[key] = SENSITIVE_KEY.test(key) ? REDACTED : redactSensitive(inner);
        }
        return result;
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
    return String(value);
}

function isEqual(a: unknown, b: unknown): boolean {
    return JSON.stringify(redactSafe(a)) === JSON.stringify(redactSafe(b));
}

// Equality is compared on the raw values (before redaction) so a changed secret still registers as a change.
function redactSafe(value: unknown): unknown {
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map(redactSafe);
    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value as Record<string, unknown>)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, inner]) => [key, redactSafe(inner)]),
        );
    }
    return value;
}

/** Only the fields that changed, redacted, as `{ before, after }`. */
export function diffChanges(before: Record<string, unknown>, after: Record<string, unknown>) {
    const changedBefore: Record<string, unknown> = {};
    const changedAfter: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (isEqual(before[key], after[key])) continue;
        changedBefore[key] = before[key];
        changedAfter[key] = after[key];
    }
    return { before: redactForDiff(changedBefore), after: redactForDiff(changedAfter) };
}

// Keeps `undefined` for added/removed keys so a diff shows "was absent" distinctly from "was null".
function redactForDiff(values: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(values).map(([key, value]) => [
            key,
            SENSITIVE_KEY.test(key) ? REDACTED : value === undefined ? undefined : redactSensitive(value),
        ]),
    );
}
