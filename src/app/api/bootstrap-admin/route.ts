import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/server/database/client";

export const runtime = "nodejs";

type Row = { id: string };

async function firstId(query: Promise<unknown>): Promise<string | null> {
    const result = await query;
    if (Array.isArray(result) && result[0] && typeof result[0] === "object" && result[0] !== null && "id" in result[0]) {
        return String((result[0] as Row).id);
    }
    const rows = (result as { rows?: Row[] } | null)?.rows;
    if (Array.isArray(rows) && rows[0]?.id) return String(rows[0].id);
    return null;
}

const DEPARTMENTS = [
    { code: "ENG", name: "Engineering", description: "Product engineering" },
    { code: "HRD", name: "Human Resources", description: "People operations" },
    { code: "FIN", name: "Finance & Payroll", description: "Finance and payroll" },
    { code: "LDR", name: "Leadership & Administration", description: "Company leadership" },
] as const;

const DESIGNATIONS = [
    "Software Engineer",
    "Team Lead",
    "Engineering Manager",
    "Chief Technology Officer",
    "Payroll Administrator",
    "HR Manager",
    "System Administrator",
    "Department Manager",
    "Employee",
] as const;

/** Minimal people so Manager / Team lead dropdowns are not empty while creating employees. */
const PEOPLE = [
    {
        email: "cto.geneza.testing@geneza.test",
        firstName: "CTO",
        lastName: "Testing",
        code: "GS-9101",
        department: "LDR",
        designation: "Chief Technology Officer",
        status: "ACTIVE",
    },
    {
        email: "manager.geneza.testing@geneza.test",
        firstName: "Manager",
        lastName: "Testing",
        code: "GS-9102",
        department: "ENG",
        designation: "Engineering Manager",
        status: "ACTIVE",
        managerEmail: "cto.geneza.testing@geneza.test",
        headOf: "ENG",
    },
    {
        email: "teamlead.geneza.testing@geneza.test",
        firstName: "Team",
        lastName: "Lead",
        code: "GS-9103",
        department: "ENG",
        designation: "Team Lead",
        status: "ACTIVE",
        managerEmail: "manager.geneza.testing@geneza.test",
    },
    {
        email: "hr.geneza.testing@geneza.test",
        firstName: "HR",
        lastName: "Admin",
        code: "GS-9104",
        department: "HRD",
        designation: "HR Manager",
        status: "ACTIVE",
        managerEmail: "cto.geneza.testing@geneza.test",
        headOf: "HRD",
    },
    {
        email: "payroll.geneza.testing@geneza.test",
        firstName: "Payroll",
        lastName: "Admin",
        code: "GS-9105",
        department: "FIN",
        designation: "Payroll Administrator",
        status: "ACTIVE",
        managerEmail: "cto.geneza.testing@geneza.test",
        headOf: "FIN",
    },
    {
        email: "employee.geneza.testing@geneza.test",
        firstName: "Employee",
        lastName: "Testing",
        code: "GS-9106",
        department: "ENG",
        designation: "Software Engineer",
        status: "ACTIVE",
        managerEmail: "manager.geneza.testing@geneza.test",
        teamLeadEmail: "teamlead.geneza.testing@geneza.test",
    },
    {
        email: "superadmin.geneza.testing@geneza.test",
        firstName: "Super",
        lastName: "Admin",
        code: "GS-9107",
        department: "LDR",
        designation: "System Administrator",
        status: "ACTIVE",
        managerEmail: "cto.geneza.testing@geneza.test",
    },
] as const;

/**
 * Temporary bootstrap: seeds departments, designations and employee records for the role test users.
 * Disabled unless BOOTSTRAP_ADMIN_SECRET is set. Remove after use.
 */
export async function POST(request: Request) {
    const secret = process.env.BOOTSTRAP_ADMIN_SECRET?.trim();
    if (!secret) {
        return NextResponse.json({ ok: false, error: "Bootstrap is disabled." }, { status: 404 });
    }
    if ((request.headers.get("authorization") ?? "") !== `Bearer ${secret}`) {
        return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
    }

    const departmentIds = new Map<string, string>();
    for (const department of DEPARTMENTS) {
        const existingId = await firstId(
            db.execute(sql`SELECT id FROM departments WHERE code = ${department.code} LIMIT 1`),
        );
        if (existingId) {
            departmentIds.set(department.code, existingId);
            continue;
        }
        const id = randomUUID();
        await db.execute(sql`
            INSERT INTO departments (id, name, code, description, is_active, created_at, updated_at)
            VALUES (${id}::uuid, ${department.name}, ${department.code}, ${department.description}, true, NOW(), NOW())
        `);
        departmentIds.set(department.code, id);
    }

    const designationIds = new Map<string, string>();
    for (const name of DESIGNATIONS) {
        const existingId = await firstId(
            db.execute(sql`SELECT id FROM designations WHERE lower(name) = lower(${name}) LIMIT 1`),
        );
        if (existingId) {
            designationIds.set(name, existingId);
            continue;
        }
        const id = randomUUID();
        await db.execute(sql`
            INSERT INTO designations (id, name, is_active, created_at, updated_at)
            VALUES (${id}::uuid, ${name}, true, NOW(), NOW())
        `);
        designationIds.set(name, id);
    }

    const employeeIdsByEmail = new Map<string, string>();

    // First pass: create/update employees without manager/team-lead links.
    for (const person of PEOPLE) {
        const userId = await firstId(db.execute(sql`SELECT id FROM users WHERE email = ${person.email} LIMIT 1`));
        const existingEmployeeId = await firstId(
            db.execute(sql`SELECT id FROM employees WHERE work_email = ${person.email} LIMIT 1`),
        );

        const departmentId = departmentIds.get(person.department)!;
        const designationId = designationIds.get(person.designation)!;

        if (existingEmployeeId) {
            employeeIdsByEmail.set(person.email, existingEmployeeId);
            await db.execute(sql`
                UPDATE employees
                SET
                    user_id = ${userId}::uuid,
                    first_name = ${person.firstName},
                    last_name = ${person.lastName},
                    department_id = ${departmentId}::uuid,
                    designation_id = ${designationId}::uuid,
                    status = ${person.status},
                    updated_at = NOW()
                WHERE id = ${existingEmployeeId}::uuid
            `);
            continue;
        }

        const employeeId = randomUUID();
        employeeIdsByEmail.set(person.email, employeeId);
        await db.execute(sql`
            INSERT INTO employees (
                id, employee_code, user_id, first_name, last_name, work_email,
                employment_type, status, date_of_joining, department_id, designation_id,
                created_at, updated_at
            ) VALUES (
                ${employeeId}::uuid, ${person.code}, ${userId}::uuid, ${person.firstName}, ${person.lastName},
                ${person.email}, 'FULL_TIME', ${person.status}, '2024-01-01',
                ${departmentId}::uuid, ${designationId}::uuid, NOW(), NOW()
            )
        `);
    }

    // Second pass: reporting lines + department heads.
    for (const person of PEOPLE) {
        const employeeId = employeeIdsByEmail.get(person.email)!;
        const managerId =
            "managerEmail" in person && person.managerEmail
                ? (employeeIdsByEmail.get(person.managerEmail) ?? null)
                : null;
        const teamLeadId =
            "teamLeadEmail" in person && person.teamLeadEmail
                ? (employeeIdsByEmail.get(person.teamLeadEmail) ?? null)
                : null;

        await db.execute(sql`
            UPDATE employees
            SET
                manager_id = ${managerId}::uuid,
                team_lead_id = ${teamLeadId}::uuid,
                updated_at = NOW()
            WHERE id = ${employeeId}::uuid
        `);

        if ("headOf" in person && person.headOf) {
            const departmentId = departmentIds.get(person.headOf)!;
            await db.execute(sql`
                UPDATE departments
                SET head_employee_id = ${employeeId}::uuid, updated_at = NOW()
                WHERE id = ${departmentId}::uuid
            `);
        }
    }

    return NextResponse.json({
        ok: true,
        departments: [...departmentIds.keys()],
        designations: [...designationIds.keys()],
        employees: [...employeeIdsByEmail.keys()],
    });
}
