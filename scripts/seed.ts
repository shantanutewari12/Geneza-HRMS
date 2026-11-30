/**
 * Development seed: one account per role so access control can be exercised locally.
 * Refuses to run in production. Passwords come from SEED_PASSWORD, or a random one is generated and printed once.
 * Never commit real credentials; these accounts exist only in your local database.
 *
 * Run: pnpm db:seed
 */
import { randomBytes } from "node:crypto";
import type { UserRole } from "@/features/auth/constants";
import { db } from "@/server/database/client";
import { findUserByEmail } from "@/server/database/data-store/users";
import { createUserAccount } from "@/server/services/user-admin";

if (process.env.NODE_ENV === "production") {
    console.error("Refusing to seed a production database.");
    process.exit(1);
}

const DEV_USERS: { email: string; name: string; roles: UserRole[] }[] = [
    { email: "rohan.mehta@geneza.test", name: "Rohan Mehta", roles: ["SUPER_ADMIN"] },
    { email: "priya.nair@geneza.test", name: "Priya Nair", roles: ["HR"] },
    { email: "anil.deshpande@geneza.test", name: "Anil Deshpande", roles: ["PAYROLL_ADMIN"] },
    { email: "kavita.rao@geneza.test", name: "Kavita Rao", roles: ["HOD"] },
    { email: "vikram.joshi@geneza.test", name: "Vikram Joshi", roles: ["MANAGER"] },
    { email: "sneha.kulkarni@geneza.test", name: "Sneha Kulkarni", roles: ["TEAM_LEAD"] },
    { email: "arjun.patil@geneza.test", name: "Arjun Patil", roles: ["EMPLOYEE"] },
];

const generated = !process.env.SEED_PASSWORD;
// 24 random bytes satisfy the password policy (length, mixed case, digit) once suffixed.
const password = process.env.SEED_PASSWORD ?? `${randomBytes(12).toString("base64url")}aA1`;

let created = 0;
for (const user of DEV_USERS) {
    if (await findUserByEmail(user.email)) continue;
    await createUserAccount({ ...user, password, actorUserId: null });
    created += 1;
    console.warn(`created ${user.email} (${user.roles.join(", ")})`);
}

console.warn(`\nSeed complete: ${created} created, ${DEV_USERS.length - created} already existed.`);
if (created > 0) {
    console.warn(
        generated
            ? `Generated password for the new accounts (shown once): ${password}`
            : "New accounts use the password from SEED_PASSWORD.",
    );
}

await db.$client.end();
