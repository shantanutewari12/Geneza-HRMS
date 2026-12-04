import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { usersTable } from "@/drizzle/schemas";
import { USER_ROLES, type UserRole } from "@/features/auth/constants";
import { createLeaveTypeSchema, applyLeaveSchema, decideLeaveSchema } from "@/features/leave/schemas";
import { createPayrollPeriodSchema, upsertPayslipSchema } from "@/features/payroll/schemas";
import { uploadDocumentSchema } from "@/features/documents/schemas";
import { ForbiddenError } from "@/lib/errors";
import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { db } from "@/server/database/client";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import {
    getPermissionsForRoles,
    PERMISSIONS,
    ROLE_PERMISSIONS,
    type PermissionType,
} from "@/server/access-control/permissions";
import { listAiPolicyDocumentsForManage } from "@/server/services/ai-documents";
import { downloadDocument, uploadDocument } from "@/server/services/documents";
import { createHelpdeskTicket, listMyHelpdeskTickets } from "@/server/services/helpdesk";
import { getEmployeePhoto, uploadEmployeePhoto } from "@/server/services/id-card";
import { applyForLeave, createLeaveType, decideLeave } from "@/server/services/leave";
import { createPayrollPeriod, downloadPayslip, publishPayslip, upsertPayslip } from "@/server/services/payroll";
import { createLocalStorage, setLocalStorageForTests } from "@/server/storage/local-storage";
import { istInstant } from "@/features/attendance/utils/ist";

const KNOWN = new Set<string>(PERMISSIONS);
const NOW = istInstant("2026-12-10", "09:00");

/** High-level grants every role must include (beyond implied EMPLOYEE self-service). */
const ROLE_MUST_HAVE: Record<UserRole, readonly PermissionType[]> = {
    EMPLOYEE: ["attendance:punch", "leave:apply", "payroll:view:self", "helpdesk:create", "asset:view:self", "ai:ask"],
    TEAM_LEAD: ["leave:approve:delegated", "timesheet:approve:delegated", "report:view:team"],
    MANAGER: ["leave:approve:team", "leave:approve:department", "employee:view:department"],
    CTO: ["employee:view:all", "leave:approve:team", "report:view:all"],
    HR: ["employee:manage", "document:manage", "helpdesk:manage", "ai:manage-documents", "leave:approve:all"],
    PAYROLL_ADMIN: ["payroll:manage", "payroll:publish", "payroll:view:all", "report:view:payroll"],
    SUPER_ADMIN: ["user:manage", "role:manage", "audit:view", "system:configure", "ai:manage-documents"],
};

/** Permissions that must remain denied for the named role (isolation / SoD). */
const ROLE_MUST_NOT_HAVE: Record<UserRole, readonly PermissionType[]> = {
    EMPLOYEE: ["employee:manage", "payroll:manage", "helpdesk:manage", "ai:manage-documents", "leave:approve:all"],
    TEAM_LEAD: ["leave:approve:team", "employee:manage", "payroll:manage"],
    MANAGER: ["leave:approve:all", "employee:manage", "payroll:manage", "employee:view:sensitive"],
    CTO: ["employee:manage", "payroll:manage", "user:manage", "employee:view:sensitive"],
    HR: ["payroll:manage", "payroll:publish", "payroll:view:all", "user:manage", "role:manage"],
    PAYROLL_ADMIN: ["employee:manage", "employee:view:sensitive", "document:manage", "ai:manage-documents"],
    SUPER_ADMIN: ["payroll:manage", "payroll:publish", "payroll:view:all"],
};

describe("RBAC audit — role grants", () => {
    it("matches expected high-level grants and denials for every role", () => {
        for (const role of USER_ROLES) {
            const granted = getPermissionsForRoles([role]);
            for (const permission of ROLE_MUST_HAVE[role]) {
                expect(granted.has(permission), `${role} should have ${permission}`).toBe(true);
            }
            for (const permission of ROLE_MUST_NOT_HAVE[role]) {
                expect(granted.has(permission), `${role} must not have ${permission}`).toBe(false);
            }
        }
    });

    it("keeps HR / payroll / super-admin segregation", () => {
        const hr = getPermissionsForRoles(["HR"]);
        const payroll = getPermissionsForRoles(["PAYROLL_ADMIN"]);
        const admin = getPermissionsForRoles(["SUPER_ADMIN"]);

        expect(hr.has("employee:manage")).toBe(true);
        expect(hr.has("payroll:manage")).toBe(false);

        expect(payroll.has("payroll:manage")).toBe(true);
        expect(payroll.has("employee:manage")).toBe(false);

        expect(admin.has("payroll:manage")).toBe(false);
        expect(admin.has("payroll:publish")).toBe(false);
    });

    it("only lists known PermissionType values on every role", () => {
        for (const role of USER_ROLES) {
            for (const permission of ROLE_PERMISSIONS[role]) {
                expect(KNOWN.has(permission)).toBe(true);
            }
        }
    });
});

describe("RBAC audit — secureAction permission literals", () => {
    it("uses only valid PermissionType values in src/server/actions/*", () => {
        const actionsDir = join(process.cwd(), "src", "server", "actions");
        const files = readdirSync(actionsDir).filter(
            (name) => name.endsWith("-actions.ts") || name === "auth-actions.ts",
        );
        expect(files.length).toBeGreaterThan(10);

        const permissionLiteral = /"([a-z]+:[a-z0-9:-]+)"/g;
        const found = new Set<string>();

        for (const file of files) {
            const source = readFileSync(join(actionsDir, file), "utf8");
            // Skip files that never declare secureAction permissions.
            if (!source.includes("secureAction") && !source.includes("permission:")) continue;

            let match: RegExpExecArray | null;
            while ((match = permissionLiteral.exec(source)) !== null) {
                const value = match[1]!;
                // Ignore MIME-ish or schema noise — permissions always contain a colon domain:action.
                if (!/^[a-z]+:[a-z]/.test(value)) continue;
                // Auth / non-permission strings sometimes appear; only keep known domain prefixes.
                if (
                    !/^(directory|employee|document|onboarding|attendance|leave|timesheet|payroll|announcement|calendar|helpdesk|asset|performance|report|ai|department|user|role|audit|system):/.test(
                        value,
                    )
                ) {
                    continue;
                }
                found.add(value);
                expect(KNOWN.has(value), `Unknown permission in ${file}: ${value}`).toBe(true);
            }
        }

        // Sanity: the suite actually saw a broad set of action permissions.
        expect(found.size).toBeGreaterThan(40);
        expect(found.has("payroll:manage")).toBe(true);
        expect(found.has("ai:manage-documents")).toBe(true);
        expect(found.has("employee:manage")).toBe(true);
    });
});

describe("RBAC audit — IDOR / isolation samples", () => {
    let fx: OrgFixture;
    let storageDir: string;

    beforeEach(async () => {
        await resetTestDatabase(db);
        fx = await createOrgFixture();
        storageDir = await mkdtemp(path.join(tmpdir(), "hrms-rbac-audit-"));
        setLocalStorageForTests(createLocalStorage(storageDir));
    });

    afterEach(async () => {
        setLocalStorageForTests(null);
        await rm(storageDir, { recursive: true, force: true }).catch(() => undefined);
    });

    type Roles = Parameters<typeof actorFor>[1];

    async function person(overrides: Parameters<typeof addEmployee>[1] = {}, roles: Roles = ["EMPLOYEE"]) {
        const { employee } = await addEmployee(fx, overrides);
        const [user] = await db
            .insert(usersTable)
            .values({ email: employee.workEmail, name: employee.firstName, passwordHash: "not-a-real-hash" })
            .returning();
        const linked = (await updateEmployeeRow(employee.id, {
            userId: user!.id,
            status: "ACTIVE",
        }))!;
        return { employee: linked, actor: actorFor(linked, roles), user: user! };
    }

    function pngBuffer() {
        return Buffer.from([
            0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00,
            0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
            0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xff, 0xff, 0x3f, 0x00, 0x05, 0xfe, 0x02, 0xfe, 0xdc,
            0xcc, 0x59, 0xe7, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
        ]);
    }

    function pdfBuffer() {
        return Buffer.from("%PDF-1.4\n%%EOF\n");
    }

    it("blocks an employee from downloading another employee's payslip", async () => {
        const admin = await person({ firstName: "Pay" }, ["EMPLOYEE", "PAYROLL_ADMIN"]);
        const owner = await person({ firstName: "Own" });
        const other = await person({ firstName: "Oth" });

        const period = await createPayrollPeriod({
            actor: admin.actor,
            input: createPayrollPeriodSchema.parse({ year: 2026, month: 7 }),
        });
        const slip = await upsertPayslip({
            actor: admin.actor,
            input: upsertPayslipSchema.parse({
                employeeId: owner.employee.id,
                periodId: period.id,
                currency: "INR",
                gross: 100000,
                net: 80000,
                basic: 50000,
                hra: 20000,
                allowances: 10000,
                deductions: 20000,
                bonus: 0,
                exGratia: 0,
                notes: null,
            }),
        });
        await publishPayslip({ actor: admin.actor, payslipId: slip.id });

        await expect(downloadPayslip({ actor: other.actor, payslipId: slip.id })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });

    it("blocks an employee from downloading another employee's document", async () => {
        const owner = await person({ firstName: "Doc" });
        const other = await person({ firstName: "Spy" });
        const uploaded = await uploadDocument({
            actor: owner.actor,
            input: uploadDocumentSchema.parse({
                category: "ID_PROOF",
                title: "Passport",
                fileName: "passport.pdf",
                contentType: "application/pdf",
                fileBase64: pdfBuffer().toString("base64"),
            }),
        });

        await expect(downloadDocument({ actor: other.actor, documentId: uploaded.id })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });

    it("blocks an employee from viewing another employee's ID card photo", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const owner = await person({ firstName: "Face" });
        const other = await person({ firstName: "Nosy" });

        await uploadEmployeePhoto({
            actor: hr.actor,
            input: {
                employeeId: owner.employee.id,
                fileName: "face.png",
                contentType: "image/png",
                fileBase64: pngBuffer().toString("base64"),
            },
        });

        await expect(getEmployeePhoto({ actor: other.actor, employeeId: owner.employee.id })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });

    it("blocks an employee from managing AI policy documents", async () => {
        const worker = await person({ firstName: "Wes" });
        await expect(
            listAiPolicyDocumentsForManage({ actor: worker.actor, filter: { page: 1, pageSize: 10 } }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("does not list another employee's helpdesk tickets on the self queue", async () => {
        const owner = await person({ firstName: "Ask" });
        const other = await person({ firstName: "Peer" });
        const ticket = await createHelpdeskTicket({
            actor: owner.actor,
            input: {
                category: "IT",
                title: "Laptop issue",
                description: "Screen flickers",
                priority: "MEDIUM",
            },
        });

        const mine = await listMyHelpdeskTickets({ actor: other.actor, filter: {} });
        expect(mine.items.map((item) => item.id)).not.toContain(ticket.id);
    });

    it("blocks a team lead from approving leave outside delegated scope", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const manager = await person({ firstName: "Maya" }, ["EMPLOYEE", "MANAGER"]);
        const lead = await person({ firstName: "Leo", managerId: manager.employee.id }, ["EMPLOYEE", "TEAM_LEAD"]);
        const outsiderLead = await person({ firstName: "Out" }, ["EMPLOYEE", "TEAM_LEAD"]);
        const worker = await person({
            firstName: "Wes",
            managerId: manager.employee.id,
            teamLeadId: lead.employee.id,
        });

        const leaveType = await createLeaveType({
            actor: hr.actor,
            input: createLeaveTypeSchema.parse({
                code: "CL",
                name: "Casual leave",
                description: null,
                annualDays: 12,
                carryForwardMax: 0,
                isPaid: true,
                allowHalfDay: true,
                countNonWorkingDays: false,
                minNoticeDays: 0,
                maxPastDays: 0,
                maxConsecutiveDays: null,
                applicableGender: null,
                isActive: true,
            }),
        });

        const request = await applyForLeave({
            actor: worker.actor,
            input: applyLeaveSchema.parse({
                leaveTypeId: leaveType.id,
                startDate: "2026-12-14",
                endDate: "2026-12-14",
                reason: "Personal",
            }),
            now: NOW,
        });

        await expect(
            decideLeave({
                actor: outsiderLead.actor,
                input: decideLeaveSchema.parse({ requestId: request.id, decision: "APPROVE" }),
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);

        // Delegated lead can still approve short leave.
        expect(
            (
                await decideLeave({
                    actor: lead.actor,
                    input: decideLeaveSchema.parse({ requestId: request.id, decision: "APPROVE" }),
                })
            ).status,
        ).toBe("APPROVED");
    });
});
