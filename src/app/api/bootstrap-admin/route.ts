import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/server/database/client";
import { findUserByEmail } from "@/server/database/data-store/users";
import { hashPassword } from "@/server/services/password";

export const runtime = "nodejs";

type RoleSeed = {
    email: string;
    name: string;
    roles: readonly ("SUPER_ADMIN" | "HR" | "PAYROLL_ADMIN" | "CTO" | "MANAGER" | "TEAM_LEAD" | "EMPLOYEE")[];
};

const ROLE_SEEDS: readonly RoleSeed[] = [
    {
        email: "superadmin.geneza.testing@geneza.test",
        name: "Super Admin",
        roles: ["SUPER_ADMIN", "EMPLOYEE"],
    },
    {
        email: "hr.geneza.testing@geneza.test",
        name: "HR Admin",
        roles: ["HR", "EMPLOYEE"],
    },
    {
        email: "payroll.geneza.testing@geneza.test",
        name: "Payroll Admin",
        roles: ["PAYROLL_ADMIN", "EMPLOYEE"],
    },
    {
        email: "cto.geneza.testing@geneza.test",
        name: "CTO",
        roles: ["CTO", "EMPLOYEE"],
    },
    {
        email: "manager.geneza.testing@geneza.test",
        name: "Department Manager",
        roles: ["MANAGER", "EMPLOYEE"],
    },
    {
        email: "teamlead.geneza.testing@geneza.test",
        name: "Team Lead",
        roles: ["TEAM_LEAD", "EMPLOYEE"],
    },
    {
        email: "employee.geneza.testing@geneza.test",
        name: "Employee",
        roles: ["EMPLOYEE"],
    },
] as const;

async function upsertUser({
    email,
    name,
    passwordHash,
    roles,
}: {
    email: string;
    name: string;
    passwordHash: string;
    roles: readonly string[];
}) {
    const existing = await findUserByEmail(email);
    let userId = existing?.id;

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
    } else {
        userId = randomUUID();
        await db.execute(sql`
            INSERT INTO users (
                id, email, name, password_hash, is_active, must_change_password,
                token_version, failed_login_attempts, password_changed_at, created_at, updated_at
            ) VALUES (
                ${userId}::uuid, ${email}, ${name}, ${passwordHash}, true, false,
                0, 0, NOW(), NOW(), NOW()
            )
        `);
    }

    for (const role of roles) {
        await db.execute(sql`
            INSERT INTO user_roles (id, user_id, role, assigned_at)
            VALUES (${randomUUID()}::uuid, ${userId!}::uuid, ${role}, NOW())
            ON CONFLICT (user_id, role) DO NOTHING
        `);
    }

    return { email, name, roles: [...roles], action: existing ? "reset" : "created" };
}

/**
 * Temporary bootstrap for production role accounts.
 * Disabled unless BOOTSTRAP_ADMIN_SECRET is set. Remove after use.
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

    let body: { password?: string; mode?: string } = {};
    try {
        body = (await request.json()) as { password?: string; mode?: string };
    } catch {
        body = {};
    }

    const password = body.password?.trim() || "123456";
    if (password.length < 6) {
        return NextResponse.json({ ok: false, error: "Password must be at least 6 characters." }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const results = [];
    for (const seed of ROLE_SEEDS) {
        results.push(await upsertUser({ ...seed, passwordHash }));
    }

    return NextResponse.json({
        ok: true,
        password,
        accounts: results,
    });
}
