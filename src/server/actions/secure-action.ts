import { z } from "zod";
import type { ActionResult } from "@/lib/actions/action-result";
import { AppError, type ActionErrorCode } from "@/lib/errors";
import type { Actor } from "@/server/access-control/actor";
import type { PermissionType } from "@/server/access-control/permissions";

type RunnerDeps = {
    getActor: () => Promise<Actor | null>;
    logError?: (error: unknown) => void;
};

type ActionConfig<TSchema extends z.ZodType, TResult> = {
    /** Any-of. Omit to allow every authenticated user (the handler must then scope data itself). */
    permission?: PermissionType | readonly PermissionType[];
    schema: TSchema;
    /** Only the change-password action opts in; every other action is blocked while a temp password is active. */
    allowWhilePasswordChangeRequired?: boolean;
    handler: (args: { actor: Actor; input: z.output<TSchema> }) => Promise<TResult>;
};

const fail = (code: ActionErrorCode, message: string, fieldErrors?: Record<string, string[]>) =>
    ({ ok: false, error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } }) as const;

/**
 * Wraps a server action in the standard pipeline:
 * authenticate -> authorise -> validate (Zod) -> handler, mapping every failure to a safe `ActionResult`.
 * Authorisation runs BEFORE validation so unauthorised callers learn nothing about the input shape.
 */
export function createActionRunner({ getActor, logError = defaultLogError }: RunnerDeps) {
    return function secureAction<TSchema extends z.ZodType, TResult>(config: ActionConfig<TSchema, TResult>) {
        return async function run(rawInput: unknown): Promise<ActionResult<TResult>> {
            try {
                const actor = await getActor();
                if (!actor) return fail("UNAUTHENTICATED", "You need to sign in to continue.");

                if (actor.mustChangePassword && !config.allowWhilePasswordChangeRequired) {
                    return fail("PASSWORD_CHANGE_REQUIRED", "Change your temporary password to continue.");
                }

                if (config.permission) {
                    const required = Array.isArray(config.permission) ? config.permission : [config.permission];
                    if (!required.some((permission) => actor.permissions.has(permission))) {
                        return fail("FORBIDDEN", "You do not have permission to do this.");
                    }
                }

                const parsed = config.schema.safeParse(rawInput);
                if (!parsed.success) {
                    return fail("VALIDATION", "Please check the highlighted fields.", toFieldErrors(parsed.error));
                }

                return { ok: true, data: await config.handler({ actor, input: parsed.data }) };
            } catch (error) {
                if (error instanceof AppError) return fail(error.code, error.message);
                logError(error);
                return fail("INTERNAL", "Something went wrong. Please try again.");
            }
        };
    };
}

/** Zod field errors, without the `undefined` entries Zod's typings allow. */
function toFieldErrors(error: z.ZodError): Record<string, string[]> {
    const entries = Object.entries(z.flattenError(error).fieldErrors as Record<string, string[] | undefined>);
    return Object.fromEntries(entries.filter((entry): entry is [string, string[]] => Array.isArray(entry[1])));
}

// Log the error name/message only: driver errors can embed connection strings or query parameters.
function defaultLogError(error: unknown) {
    console.error("Unhandled server action error:", error instanceof Error ? error.name : typeof error);
}
