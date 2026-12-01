/**
 * Development seed: a small company with one person per role, so access control and the org chart can be
 * exercised locally. Refuses to run in production. Passwords come from SEED_PASSWORD, or a random one is generated
 * and printed once. Never commit real credentials; these accounts exist only in your local database.
 *
 * Run: pnpm db:seed            (adds whatever is missing; safe to repeat)
 *      pnpm db:seed -- --reset (first removes every @geneza.test account and the org data, then re-creates it)
 */
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { departmentsTable, designationsTable, employeesTable } from "@/drizzle/schemas";
import type { UserRole } from "@/features/auth/constants";
import { createEmployeeSchema } from "@/features/employees/schemas";
import { updateDepartmentSchema } from "@/features/organization/schemas";
import { db } from "@/server/database/client";
import { findEmployeeByWorkEmail, updateEmployeeRow } from "@/server/database/data-store/employees";
import { listOnboardingTasks } from "@/server/database/data-store/onboarding";
import { listDepartments, listDesignations } from "@/server/database/data-store/organization";
import { findUserByEmail } from "@/server/database/data-store/users";
import { completeOnboardingTask, createEmployee } from "@/server/services/employee-admin";
import { createDepartment, createDesignation, updateDepartment } from "@/server/services/organization-admin";
import { createUserAccount } from "@/server/services/user-admin";

if (process.env.NODE_ENV === "production") {
    console.error("Refusing to seed a production database.");
    process.exit(1);
}

const DEPARTMENTS = [
    { code: "ENG", name: "Engineering" },
    { code: "HRD", name: "Human Resources" },
    { code: "FIN", name: "Finance & Payroll" },
    { code: "LDR", name: "Leadership & Administration" },
];

/** Listed in the order the team asked for: employee, team lead, HOD/manager, CTO, payroll, HR, super admin. */
const PEOPLE: {
    key: string;
    firstName: string;
    lastName: string | null;
    email: string;
    role: UserRole;
    department: string;
    designation: string;
    manager?: string;
    teamLead?: string;
    headOf?: string;
    joined: string;
}[] = [
    {
        key: "shantanu",
        firstName: "Shantanu",
        lastName: null,
        email: "shantanu@geneza.test",
        role: "EMPLOYEE",
        department: "ENG",
        designation: "Software Engineer",
        manager: "paul",
        teamLead: "joshua",
        joined: "2025-06-02",
    },
    {
        key: "joshua",
        firstName: "Joshua",
        lastName: null,
        email: "joshua@geneza.test",
        role: "TEAM_LEAD",
        department: "ENG",
        designation: "Team Lead",
        manager: "paul",
        joined: "2024-03-11",
    },
    {
        key: "paul",
        firstName: "Paul",
        lastName: null,
        email: "paul@geneza.test",
        role: "MANAGER",
        department: "ENG",
        designation: "Engineering Manager",
        manager: "geoff",
        headOf: "ENG",
        joined: "2022-09-05",
    },
    {
        key: "geoff",
        firstName: "Geoff",
        lastName: "Finny",
        email: "geoff.finny@geneza.test",
        role: "CTO",
        department: "LDR",
        designation: "Chief Technology Officer",
        headOf: "LDR",
        joined: "2020-01-06",
    },
    {
        key: "anand",
        firstName: "Anand",
        lastName: "Mani",
        email: "anand.mani@geneza.test",
        role: "PAYROLL_ADMIN",
        department: "FIN",
        designation: "Payroll Administrator",
        manager: "geoff",
        headOf: "FIN",
        joined: "2023-02-13",
    },
    {
        key: "saurabh",
        firstName: "Saurabh",
        lastName: "Gupta",
        email: "saurabh.gupta@geneza.test",
        role: "HR",
        department: "HRD",
        designation: "HR Manager",
        manager: "geoff",
        headOf: "HRD",
        joined: "2022-11-21",
    },
    {
        key: "sachin",
        firstName: "Sachin",
        lastName: null,
        email: "sachin@geneza.test",
        role: "SUPER_ADMIN",
        department: "LDR",
        designation: "System Administrator",
        manager: "geoff",
        joined: "2021-05-17",
    },
];

const generated = !process.env.SEED_PASSWORD;
// 24 random bytes satisfy the password policy (length, mixed case, digit) once suffixed.
const password = process.env.SEED_PASSWORD ?? `${randomBytes(12).toString("base64url")}aA1`;

if (process.argv.includes("--reset")) {
    await db.delete(employeesTable);
    await db.delete(departmentsTable);
    await db.delete(designationsTable);
    // The audit log is append-only and keeps its actors, so accounts that appear in it are kept (and reused below).
    await db.execute(sql`
        delete from users
        where email like '%@geneza.test'
          and not exists (select 1 from audit_logs where audit_logs.actor_user_id = users.id)
    `);
    await db.execute(sql`alter sequence employee_code_seq restart with 1`);
    console.warn("Removed existing development users and organisation data.");
}
// Departments and designations (heads are assigned once the people exist).
const departmentIds = new Map((await listDepartments()).map((department) => [department.code, department.id]));
for (const department of DEPARTMENTS) {
    if (departmentIds.has(department.code)) continue;
    const created = await createDepartment({
        actorUserId: null,
        input: { ...department, description: null, headEmployeeId: null },
    });
    departmentIds.set(created.code, created.id);
}
const designationIds = new Map((await listDesignations()).map((designation) => [designation.name, designation.id]));
for (const { designation } of PEOPLE) {
    if (designationIds.has(designation)) continue;
    const created = await createDesignation({ actorUserId: null, input: { name: designation } });
    designationIds.set(created.name, created.id);
}

// People are created managers-first so every reporting line can be set at creation time.
const employeeIds = new Map<string, string>();
const depth = (key: string | undefined): number => {
    const person = PEOPLE.find((candidate) => candidate.key === key);
    if (!person) return -1;
    return 1 + Math.max(depth(person.manager), depth(person.teamLead));
};
let created = 0;
for (const person of [...PEOPLE].sort((a, b) => depth(a.key) - depth(b.key))) {
    const existing = await findEmployeeByWorkEmail(person.email);
    if (existing) {
        employeeIds.set(person.key, existing.id);
        continue;
    }

    const { employee } = await createEmployee({
        actorUserId: null,
        input: createEmployeeSchema.parse({
            firstName: person.firstName,
            lastName: person.lastName,
            workEmail: person.email,
            dateOfJoining: person.joined,
            employmentType: "FULL_TIME",
            departmentId: departmentIds.get(person.department),
            designationId: designationIds.get(person.designation),
            managerId: person.manager ? employeeIds.get(person.manager) : null,
            teamLeadId: person.teamLead ? employeeIds.get(person.teamLead) : null,
            workLocation: "Chennai",
            createLogin: false,
        }),
    });
    employeeIds.set(person.key, employee.id);

    const user =
        (await findUserByEmail(person.email)) ??
        (await createUserAccount({
            email: person.email,
            name: [person.firstName, person.lastName].filter(Boolean).join(" "),
            password,
            roles: [person.role],
            actorUserId: null,
        }));
    await updateEmployeeRow(employee.id, { userId: user.id });
    // Seeded people have already joined: finish their onboarding checklist.
    for (const task of await listOnboardingTasks(employee.id)) {
        await completeOnboardingTask({ actorUserId: null, taskId: task.id, completed: true });
    }
    created += 1;
}

// Department heads give HOD / Manager users their department-wide scope.
for (const person of PEOPLE) {
    if (!person.headOf) continue;
    const departmentId = departmentIds.get(person.headOf);
    const department = (await listDepartments()).find((row) => row.id === departmentId);
    if (!department || department.headEmployeeId) continue;
    await updateDepartment({
        actorUserId: null,
        input: updateDepartmentSchema.parse({
            departmentId: department.id,
            name: department.name,
            code: department.code,
            description: department.description,
            headEmployeeId: employeeIds.get(person.key) ?? null,
            isActive: true,
        }),
    });
}

console.warn("\nDevelopment accounts (sign in with the email):");
for (const person of PEOPLE) console.warn(`  ${person.role.padEnd(14)} ${person.email}`);
console.warn(`\nSeed complete: ${created} people created, ${PEOPLE.length - created} already existed.`);
if (created > 0) {
    console.warn(
        generated
            ? `Generated password for the new accounts (shown once): ${password}`
            : "New accounts use the password from SEED_PASSWORD.",
    );
}

await db.$client.end();
