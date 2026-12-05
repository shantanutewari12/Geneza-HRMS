/**
 * Creates or resets a SUPER_ADMIN over Neon HTTP (works when TCP 5432 is blocked).
 *
 * Run: pnpm ensure:admin -- --email you@example.com --name "Your Name" --password "123456"
 */
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";

const { values } = parseArgs({
    options: {
        email: { type: "string" },
        name: { type: "string" },
        password: { type: "string" },
    },
});

if (!values.email || !values.name || !values.password) {
    console.error('Usage: pnpm ensure:admin -- --email <email> --name "<full name>" --password "<password>"');
    process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!databaseUrl) {
    console.error("DATABASE_URL is missing. Set it in .env.local (Neon connection string).");
    process.exit(1);
}

const email = values.email.trim().toLowerCase();
const name = values.name.trim();
const password = values.password;
if (password.length < 6) {
    console.error("Password must be at least 6 characters.");
    process.exit(1);
}

const sql = neon(databaseUrl);
const passwordHash = await bcrypt.hash(password, 12);
const now = new Date().toISOString();

const existing = await sql`
  SELECT id, email
  FROM users
  WHERE email = ${email}
  LIMIT 1
`;

if (existing[0]) {
    const userId = existing[0].id as string;
    await sql`
      UPDATE users
      SET
        name = ${name},
        password_hash = ${passwordHash},
        is_active = true,
        must_change_password = false,
        failed_login_attempts = 0,
        locked_until = NULL,
        token_version = token_version + 1,
        password_changed_at = ${now}::timestamptz,
        updated_at = ${now}::timestamptz
      WHERE id = ${userId}::uuid
    `;
    await sql`
      INSERT INTO user_roles (id, user_id, role, assigned_at)
      VALUES (${randomUUID()}::uuid, ${userId}::uuid, 'EMPLOYEE', ${now}::timestamptz)
      ON CONFLICT (user_id, role) DO NOTHING
    `;
    await sql`
      INSERT INTO user_roles (id, user_id, role, assigned_at)
      VALUES (${randomUUID()}::uuid, ${userId}::uuid, 'SUPER_ADMIN', ${now}::timestamptz)
      ON CONFLICT (user_id, role) DO NOTHING
    `;
    console.warn(`Reset super admin ${email}. Sign in with the password you passed.`);
} else {
    const userId = randomUUID();
    await sql`
      INSERT INTO users (
        id, email, name, password_hash, is_active, must_change_password,
        token_version, failed_login_attempts, password_changed_at, created_at, updated_at
      ) VALUES (
        ${userId}::uuid, ${email}, ${name}, ${passwordHash}, true, false,
        0, 0, ${now}::timestamptz, ${now}::timestamptz, ${now}::timestamptz
      )
    `;
    await sql`
      INSERT INTO user_roles (id, user_id, role, assigned_at)
      VALUES
        (${randomUUID()}::uuid, ${userId}::uuid, 'EMPLOYEE', ${now}::timestamptz),
        (${randomUUID()}::uuid, ${userId}::uuid, 'SUPER_ADMIN', ${now}::timestamptz)
    `;
    console.warn(`Created super admin ${email}. Sign in with the password you passed.`);
}
