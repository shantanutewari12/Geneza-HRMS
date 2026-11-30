/**
 * Creates the first SUPER_ADMIN (safe for production). The account gets a random temporary password, printed once,
 * and must change it at first sign-in.
 *
 * Run: pnpm admin:create -- --email you@company.com --name "Your Name"
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { db } from "@/server/database/client";
import { createUserAccount } from "@/server/services/user-admin";

const { values } = parseArgs({ options: { email: { type: "string" }, name: { type: "string" } } });

if (!values.email || !values.name) {
    console.error('Usage: pnpm admin:create -- --email <email> --name "<full name>"');
    process.exit(1);
}

const temporaryPassword = `${randomBytes(12).toString("base64url")}aA1`;

try {
    const user = await createUserAccount({
        email: values.email,
        name: values.name,
        password: temporaryPassword,
        roles: ["SUPER_ADMIN"],
        actorUserId: null,
        mustChangePassword: true,
    });
    console.warn(`Created super admin ${user.email}.`);
    console.warn(`Temporary password (shown once, must be changed at first sign-in): ${temporaryPassword}`);
} catch (error) {
    console.error(error instanceof Error ? error.message : "Failed to create the admin.");
    process.exitCode = 1;
}

await db.$client.end();
