export type ActionErrorCode =
    | "UNAUTHENTICATED"
    | "FORBIDDEN"
    | "PASSWORD_CHANGE_REQUIRED"
    | "VALIDATION"
    | "NOT_FOUND"
    | "CONFLICT"
    | "RATE_LIMITED"
    | "INTERNAL";

/** Errors whose message is safe to show to the end user. Anything else is treated as an internal failure. */
export class AppError extends Error {
    constructor(
        readonly code: ActionErrorCode,
        message: string,
    ) {
        super(message);
        this.name = new.target.name;
    }
}

export class UnauthenticatedError extends AppError {
    constructor(message = "You need to sign in to continue.") {
        super("UNAUTHENTICATED", message);
    }
}

export class ForbiddenError extends AppError {
    constructor(message = "You do not have permission to do this.") {
        super("FORBIDDEN", message);
    }
}

export class NotFoundError extends AppError {
    constructor(message = "The requested record was not found.") {
        super("NOT_FOUND", message);
    }
}

export class ConflictError extends AppError {
    constructor(message: string) {
        super("CONFLICT", message);
    }
}

export class RateLimitedError extends AppError {
    constructor(message = "Too many attempts. Please try again later.") {
        super("RATE_LIMITED", message);
    }
}
