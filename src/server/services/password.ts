import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

// Cost 12 is the production baseline; tests use the minimum so the suite stays fast.
const BCRYPT_COST = process.env.NODE_ENV === "test" ? 4 : 12;

export function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_COST);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
}

let dummyHash: Promise<string> | undefined;

/**
 * A valid hash for a throwaway password. Verifying against it when a user does not exist keeps the response time
 * of "unknown email" and "wrong password" indistinguishable (prevents user enumeration by timing).
 */
export function getDummyHash(): Promise<string> {
    dummyHash ??= hashPassword(crypto.randomUUID());
    return dummyHash;
}

/** One-time password for new accounts. 96 random bits, plus a suffix that satisfies the strength policy. */
export function generateTemporaryPassword(): string {
    return `${randomBytes(12).toString("base64url")}aA1`;
}
