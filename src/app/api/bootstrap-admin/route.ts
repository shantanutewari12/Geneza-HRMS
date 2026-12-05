import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "@/server/services/password";
import { db } from "@/server/database/client";
import { findUserByEmail } from "@/server/database/data-store/users";
import { sql } from "drizzle-orm";

export const runtime = "nodejs";

/**
 * Temporary one-shot bootstrap for production when local DB access is blocked.
 * Disabled unless BOOTSTRAP_ADMIN_SECRET is set. Remove this route after first use.
 */
export async function POST(request: Request) {
    const secret = process.env.BOOTSTRAP_ADMIN_SECRET?.trim();
    if (!secret) {
        return NextResponse.json({ ok: false, error: "Bootstrap is disabled." }, { status: 404 });
    }

    const auth = request.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${secret}`) {
        return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
    }

    let body: { email?: string; name?: string; password?: string };
    try {
        body = (await request.json()) as { email?: string; name?: string; password?: string };
    } catch {
        return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
    }

    const email = body.email?.trim().toLowerCase() ?? "";
    const name = body.name?.trim() ?? "";
    const password = body.password ?? "";
    if (!email.includes("@") || name.length < 1 || password.length < 6) {
        return NextResponse.json(
            { ok: false, error: "Provide email, name, and a password of at least 6 characters." },
            { status: 400 },
        );
    }

    const passwordHash = await hashPassword(password);
    const existing = await findUserByEmail(email);

    if (existing) {
        await db.execute(sql`
            UPDATE users
            SET
                name = ${name},
                password_hash = ${passwordHash},
                is_active = true,
                must_change_password = false,
                failed_login_attempts = 0,
                locked_until = NULL,
                token_version = token_version + 1,
                password_changed_at = NOW(),
                updated_at = NOW()
            WHERE id = ${existing.id}::uuid
        `);
        await db.execute(sql`
            INSERT INTO user_roles (id, user_id, role, assigned_at)
            VALUES (${randomUUID()}::uuid, ${existing.id}::uuid, 'EMPLOYEE', NOW())
            ON CONFLICT (user_id, role) DO NOTHING
        `);
        await db.execute(sql`
            INSERT INTO user_roles (id, user_id, role, assigned_at)
            VALUES (${randomUUID()}::uuid, ${existing.id}::uuid, 'SUPER_ADMIN', NOW())
            ON CONFLICT (user_id, role) DO NOTHING
        `);
        return NextResponse.json({ ok: true, action: "reset", email });
    }

    const userId = randomUUID();
    await db.execute(sql`
        INSERT INTO users (
            id, email, name, password_hash, is_active, must_change_password,
            token_version, failed_login_attempts, password_changed_at, created_at, updated_at
        ) VALUES (
            ${userId}::uuid, ${email}, ${name}, ${passwordHash}, true, false,
            0, 0, NOW(), NOW(), NOW()
        )
    `);
    await db.execute(sql`
        INSERT INTO user_roles (id, user_id, role, assigned_at)
        VALUES
            (${randomUUID()}::uuid, ${userId}::uuid, 'EMPLOYEE', NOW()),
            (${randomUUID()}::uuid, ${userId}::uuid, 'SUPER_ADMIN', NOW())
    `);

    return NextResponse.json({ ok: true, action: "created", email });
}
