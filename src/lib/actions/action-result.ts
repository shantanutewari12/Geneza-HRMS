import type { ActionErrorCode } from "@/lib/errors";

/** Uniform return shape of every server action. Safe to send to the browser. */
export type ActionResult<T> =
    | { ok: true; data: T }
    | { ok: false; error: { code: ActionErrorCode; message: string; fieldErrors?: Record<string, string[]> } };

/** Thrown on the client when an action reports a failure, so React Query's `onError` handles it. */
export class ActionError extends Error {
    constructor(
        readonly code: ActionErrorCode,
        message: string,
        readonly fieldErrors?: Record<string, string[]>,
    ) {
        super(message);
        this.name = "ActionError";
    }
}

/** Use inside `queryFn` / `mutationFn`: returns the data or throws an `ActionError`. */
export function unwrapAction<T>(result: ActionResult<T>): T {
    if (result.ok) return result.data;
    throw new ActionError(result.error.code, result.error.message, result.error.fieldErrors);
}
