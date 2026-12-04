import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { usersTable } from "@/drizzle/schemas";
import { createPayrollPeriodSchema, upsertPayslipSchema } from "@/features/payroll/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import {
    assertValidPayslipPdf,
    closePayrollPeriod,
    createPayrollPeriod,
    downloadPayslip,
    getPayrollSnapshot,
    listMyPayslips,
    listPeriodPayslips,
    publishPayslip,
    unpublishPayslip,
    upsertPayslip,
} from "@/server/services/payroll";
import { createLocalStorage, setLocalStorageForTests } from "@/server/storage/local-storage";

let fx: OrgFixture;
let storageDir: string;

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
    storageDir = await mkdtemp(path.join(tmpdir(), "hrms-payroll-"));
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
    const linked = (await updateEmployeeRow(employee.id, { userId: user!.id }))!;
    return { employee: linked, actor: actorFor(linked, roles), user: user! };
}

const amounts = {
    currency: "INR",
    gross: 100000,
    net: 80000,
    basic: 50000,
    hra: 20000,
    allowances: 10000,
    deductions: 20000,
    bonus: 5000,
    exGratia: 0,
    notes: null as string | null,
};

function samplePdf(extra = " payroll") {
    return Buffer.from(`%PDF-1.4${extra}\n%%EOF\n`);
}

describe("assertValidPayslipPdf", () => {
    it("accepts a small PDF and rejects non-PDF / wrong MIME", () => {
        const ok = assertValidPayslipPdf({
            buffer: samplePdf(),
            fileName: "slip.pdf",
            contentType: "application/pdf",
            size: samplePdf().byteLength,
        });
        expect(ok).toBe("slip.pdf");

        expect(() =>
            assertValidPayslipPdf({
                buffer: Buffer.from("not-a-pdf"),
                fileName: "slip.pdf",
                contentType: "application/pdf",
                size: 8,
            }),
        ).toThrow(/valid PDF/);

        expect(() =>
            assertValidPayslipPdf({
                buffer: samplePdf(),
                fileName: "slip.pdf",
                contentType: "image/png",
                size: samplePdf().byteLength,
            }),
        ).toThrow(/PDF/);
    });
});

describe("payroll periods and payslips", () => {
    it("lets payroll admin open and close periods with audit", async () => {
        const admin = await person({ firstName: "Anand" }, ["EMPLOYEE", "PAYROLL_ADMIN"]);
        const period = await createPayrollPeriod({
            actor: admin.actor,
            input: createPayrollPeriodSchema.parse({ year: 2026, month: 11 }),
        });
        expect(period).toMatchObject({ label: "Nov 2026", status: "OPEN", year: 2026, month: 11 });

        const closed = await closePayrollPeriod({ actor: admin.actor, periodId: period.id });
        expect(closed.status).toBe("CLOSED");

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(
            logs.items
                .map((log) => log.action)
                .filter((action) => action.startsWith("PAYROLL_"))
                .sort(),
        ).toEqual(["PAYROLL_PERIOD_CLOSED", "PAYROLL_PERIOD_CREATED"]);
    });

    it("blocks employees from managing periods", async () => {
        const worker = await person({ firstName: "Wes" });
        await expect(
            createPayrollPeriod({
                actor: worker.actor,
                input: createPayrollPeriodSchema.parse({ year: 2026, month: 12 }),
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("creates a generated draft, publishes, lists for employee, and audits download", async () => {
        const admin = await person({ firstName: "Anand" }, ["EMPLOYEE", "PAYROLL_ADMIN"]);
        const worker = await person({ firstName: "Shantanu" });
        const period = await createPayrollPeriod({
            actor: admin.actor,
            input: createPayrollPeriodSchema.parse({ year: 2026, month: 10 }),
        });

        const draft = await upsertPayslip({
            actor: admin.actor,
            input: upsertPayslipSchema.parse({
                employeeId: worker.employee.id,
                periodId: period.id,
                ...amounts,
            }),
        });
        expect(draft.status).toBe("DRAFT");
        expect(draft.created).toBe(true);
        expect(draft.fileName).toMatch(/^GENEZA_.+_202610\.pdf$/);

        const mineBefore = await listMyPayslips({ actor: worker.actor });
        expect(mineBefore.total).toBe(0);

        const published = await publishPayslip({ actor: admin.actor, payslipId: draft.id });
        expect(published.status).toBe("PUBLISHED");
        const again = await publishPayslip({ actor: admin.actor, payslipId: draft.id });
        expect(again.status).toBe("PUBLISHED");

        const mine = await listMyPayslips({ actor: worker.actor });
        expect(mine.total).toBe(1);
        expect(mine.items[0]?.net).toBe(80000);

        const snapshot = await getPayrollSnapshot({ actor: worker.actor });
        expect(snapshot.latest?.id).toBe(draft.id);

        const downloaded = await downloadPayslip({ actor: worker.actor, payslipId: draft.id });
        expect(downloaded.buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
        expect(downloaded.fileName).toBe(draft.fileName);

        const adminList = await listPeriodPayslips({
            actor: admin.actor,
            filter: { periodId: period.id },
        });
        expect(adminList.total).toBe(1);

        const logs = await listAuditLogs({ offset: 0, limit: 50 });
        const actions = logs.items.map((log) => log.action).filter((action) => action.startsWith("PAY"));
        expect(actions).toEqual(
            expect.arrayContaining([
                "PAYROLL_PERIOD_CREATED",
                "PAYSLIP_UPLOADED",
                "PAYSLIP_PUBLISHED",
                "PAYSLIP_DOWNLOADED",
            ]),
        );
    });

    it("blocks create/edit after period close and supports unpublish while open", async () => {
        const admin = await person({ firstName: "Anand" }, ["EMPLOYEE", "PAYROLL_ADMIN"]);
        const worker = await person({ firstName: "Wes" });
        const period = await createPayrollPeriod({
            actor: admin.actor,
            input: createPayrollPeriodSchema.parse({ year: 2026, month: 9 }),
        });
        const draft = await upsertPayslip({
            actor: admin.actor,
            input: upsertPayslipSchema.parse({
                employeeId: worker.employee.id,
                periodId: period.id,
                ...amounts,
            }),
        });
        await publishPayslip({ actor: admin.actor, payslipId: draft.id });
        await unpublishPayslip({ actor: admin.actor, payslipId: draft.id });

        await closePayrollPeriod({ actor: admin.actor, periodId: period.id });
        await expect(
            upsertPayslip({
                actor: admin.actor,
                input: upsertPayslipSchema.parse({
                    employeeId: worker.employee.id,
                    periodId: period.id,
                    ...amounts,
                    net: 81000,
                }),
            }),
        ).rejects.toBeInstanceOf(ConflictError);

        await expect(unpublishPayslip({ actor: admin.actor, payslipId: draft.id })).rejects.toBeInstanceOf(
            ConflictError,
        );
    });

    it("prevents employees from downloading another person's payslip", async () => {
        const admin = await person({ firstName: "Anand" }, ["EMPLOYEE", "PAYROLL_ADMIN"]);
        const a = await person({ firstName: "Alice" });
        const b = await person({ firstName: "Bob" });
        const period = await createPayrollPeriod({
            actor: admin.actor,
            input: createPayrollPeriodSchema.parse({ year: 2026, month: 8 }),
        });
        const slip = await upsertPayslip({
            actor: admin.actor,
            input: upsertPayslipSchema.parse({
                employeeId: a.employee.id,
                periodId: period.id,
                ...amounts,
            }),
        });
        await publishPayslip({ actor: admin.actor, payslipId: slip.id });

        await expect(downloadPayslip({ actor: b.actor, payslipId: slip.id })).rejects.toBeInstanceOf(ForbiddenError);
        await expect(
            downloadPayslip({ actor: a.actor, payslipId: "00000000-0000-0000-0000-000000000099" }),
        ).rejects.toBeInstanceOf(NotFoundError);
    });
});
