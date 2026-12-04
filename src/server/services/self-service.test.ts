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
import { createAnnouncementSchema } from "@/features/announcements/schemas";
import { createCompanyEventSchema } from "@/features/calendar/schemas";
import { uploadDocumentSchema } from "@/features/documents/schemas";
import { updateBloodGroupSchema } from "@/features/id-card/schemas";
import { submitProfileChangeSchema } from "@/features/profile-requests/schemas";
import { ConflictError, ForbiddenError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { listAuditLogs } from "@/server/database/data-store/audit-logs";
import { findEmployeeById, updateEmployeeRow } from "@/server/database/data-store/employees";
import {
    createAnnouncement,
    getAnnouncementUnreadCount,
    listAnnouncements,
    openAnnouncement,
} from "@/server/services/announcements";
import { createCompanyEvent, getCompanyCalendarMonth, removeCompanyEvent } from "@/server/services/company-calendar";
import { deleteDocument, downloadDocument, listDocuments, uploadDocument } from "@/server/services/documents";
import {
    downloadMyIdCard,
    getMyIdCard,
    updateEmployeeBloodGroup,
    uploadEmployeePhoto,
} from "@/server/services/id-card";
import { generateIdCardPdf } from "@/server/services/id-card-pdf";
import {
    approveProfileChangeRequest,
    cancelProfileChangeRequest,
    rejectProfileChangeRequest,
    submitProfileChangeRequest,
} from "@/server/services/profile-requests";
import { assertValidDocumentFile, assertValidImageFile } from "@/server/storage/file-validation";
import { createLocalStorage, setLocalStorageForTests } from "@/server/storage/local-storage";

let fx: OrgFixture;
let storageDir: string;

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
    storageDir = await mkdtemp(path.join(tmpdir(), "hrms-self-service-"));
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

describe("file validation", () => {
    it("accepts PNG photos and rejects non-images", () => {
        const ok = assertValidImageFile(
            { buffer: pngBuffer(), fileName: "photo.png", contentType: "image/png", size: pngBuffer().byteLength },
            { maxBytes: 2 * 1024 * 1024, allowedMimes: ["image/jpeg", "image/png"] },
        );
        expect(ok.contentType).toBe("image/png");
        expect(() =>
            assertValidImageFile(
                { buffer: Buffer.from("nope"), fileName: "x.png", contentType: "image/png", size: 4 },
                { maxBytes: 2 * 1024 * 1024, allowedMimes: ["image/jpeg", "image/png"] },
            ),
        ).toThrow(/valid JPEG or PNG/);
    });

    it("accepts PDF documents and rejects wrong magic bytes", () => {
        const ok = assertValidDocumentFile(
            { buffer: pdfBuffer(), fileName: "id.pdf", contentType: "application/pdf", size: pdfBuffer().byteLength },
            { maxBytes: 5 * 1024 * 1024, allowedMimes: ["application/pdf", "image/jpeg", "image/png"] },
        );
        expect(ok.extension).toBe(".pdf");
        expect(() =>
            assertValidDocumentFile(
                { buffer: Buffer.from("nope"), fileName: "id.pdf", contentType: "application/pdf", size: 4 },
                { maxBytes: 5 * 1024 * 1024, allowedMimes: ["application/pdf", "image/jpeg", "image/png"] },
            ),
        ).toThrow(/valid PDF/);
    });
});

describe("digital ID card", () => {
    it("lets an employee view and download their card, and audits download", async () => {
        const worker = await person({
            firstName: "Shantanu",
            lastName: null,
            phone: "9368042721",
            gender: "MALE",
        });
        await updateEmployeeBloodGroup({
            actor: (await person({ firstName: "Saurabh" }, ["EMPLOYEE", "HR"])).actor,
            input: updateBloodGroupSchema.parse({ employeeId: worker.employee.id, bloodGroup: "O-ve" }),
        });

        const card = await getMyIdCard({ actor: worker.actor });
        expect(card).toMatchObject({
            fullName: "Shantanu",
            bloodGroup: "O-ve",
            phone: "9368042721",
        });

        const pdf = await downloadMyIdCard({ actor: worker.actor });
        expect(pdf.contentType).toBe("application/pdf");
        expect(pdf.fileName).toMatch(/^GENEZA_ID_/);
        expect(pdf.buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(logs.items.map((log) => log.action)).toEqual(
            expect.arrayContaining(["EMPLOYEE_BLOOD_GROUP_UPDATED", "ID_CARD_DOWNLOADED"]),
        );
    });

    it("generates a PDF with company header even without a photo", async () => {
        const buffer = await generateIdCardPdf({
            employeeCode: "GS-0001",
            fullName: "Shantanu Tiwari",
            genderLabel: "Male",
            bloodGroup: "O-ve",
            departmentName: "IT",
            designationName: "Associate Software Developer",
            phone: "9368042721",
        });
        expect(buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
    });

    it("lets HR upload a photo", async () => {
        const hr = await person({ firstName: "Saurabh" }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        const updated = await uploadEmployeePhoto({
            actor: hr.actor,
            input: {
                employeeId: worker.employee.id,
                fileName: "face.png",
                contentType: "image/png",
                fileBase64: pngBuffer().toString("base64"),
            },
        });
        expect(updated.hasPhoto).toBe(true);
        const row = await findEmployeeById(worker.employee.id);
        expect(row?.photoFileKey).toMatch(/^photos\//);
    });
});

describe("employee documents", () => {
    it("lets an employee upload and download own documents, and HR delete", async () => {
        const worker = await person({ firstName: "Wes" });
        const hr = await person({ firstName: "Saurabh" }, ["EMPLOYEE", "HR"]);

        const uploaded = await uploadDocument({
            actor: worker.actor,
            input: uploadDocumentSchema.parse({
                category: "ID_PROOF",
                title: "Aadhaar",
                fileName: "aadhaar.pdf",
                contentType: "application/pdf",
                fileBase64: pdfBuffer().toString("base64"),
            }),
        });
        expect(uploaded.title).toBe("Aadhaar");

        const listed = await listDocuments({ actor: worker.actor, filter: { page: 1, pageSize: 10 } });
        expect(listed.items).toHaveLength(1);

        const downloaded = await downloadDocument({ actor: worker.actor, documentId: uploaded.id });
        expect(downloaded.fileName).toMatch(/aadhaar/i);

        await deleteDocument({ actor: hr.actor, documentId: uploaded.id });
        const after = await listDocuments({ actor: worker.actor, filter: { page: 1, pageSize: 10 } });
        expect(after.items).toHaveLength(0);

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(logs.items.map((log) => log.action)).toEqual(
            expect.arrayContaining(["DOCUMENT_UPLOADED", "DOCUMENT_DOWNLOADED", "DOCUMENT_DELETED"]),
        );
    });

    it("blocks employees from deleting documents", async () => {
        const worker = await person({ firstName: "Wes" });
        const uploaded = await uploadDocument({
            actor: worker.actor,
            input: uploadDocumentSchema.parse({
                category: "OTHER",
                title: "Note",
                fileName: "note.pdf",
                contentType: "application/pdf",
                fileBase64: pdfBuffer().toString("base64"),
            }),
        });
        await expect(deleteDocument({ actor: worker.actor, documentId: uploaded.id })).rejects.toBeInstanceOf(
            ForbiddenError,
        );
    });
});

describe("profile change requests", () => {
    it("submits, cancels, and reviews with apply-on-approve", async () => {
        const worker = await person({ firstName: "Wes", phone: "1111111111" });
        const hr = await person({ firstName: "Saurabh" }, ["EMPLOYEE", "HR"]);

        const request = await submitProfileChangeRequest({
            actor: worker.actor,
            input: submitProfileChangeSchema.parse({
                requestedChanges: { phone: "9998887777", city: "Lucknow" },
                note: "Moved",
            }),
        });
        expect(request.status).toBe("PENDING");

        await expect(
            submitProfileChangeRequest({
                actor: worker.actor,
                input: submitProfileChangeSchema.parse({ requestedChanges: { phone: "2222222222" } }),
            }),
        ).rejects.toBeInstanceOf(ConflictError);

        await cancelProfileChangeRequest({ actor: worker.actor, requestId: request.id });

        const again = await submitProfileChangeRequest({
            actor: worker.actor,
            input: submitProfileChangeSchema.parse({
                requestedChanges: { phone: "9368042721", city: "Lucknow" },
            }),
        });
        await approveProfileChangeRequest({
            actor: hr.actor,
            input: { requestId: again.id, decisionNote: "Looks good" },
        });
        const updated = await findEmployeeById(worker.employee.id);
        expect(updated?.phone).toBe("9368042721");
        expect(updated?.city).toBe("Lucknow");
    });

    it("denies self-approval and supports reject", async () => {
        const hrAsSelf = await person({ firstName: "Saurabh", phone: "5555555555" }, ["EMPLOYEE", "HR"]);
        const request = await submitProfileChangeRequest({
            actor: hrAsSelf.actor,
            input: submitProfileChangeSchema.parse({ requestedChanges: { phone: "4444444444" } }),
        });
        await expect(
            approveProfileChangeRequest({
                actor: hrAsSelf.actor,
                input: { requestId: request.id, decisionNote: null },
            }),
        ).rejects.toBeInstanceOf(ForbiddenError);

        const otherHr = await person({ firstName: "Priya" }, ["EMPLOYEE", "HR"]);
        await rejectProfileChangeRequest({
            actor: otherHr.actor,
            input: { requestId: request.id, decisionNote: "Incomplete" },
        });
        const unchanged = await findEmployeeById(hrAsSelf.employee.id);
        expect(unchanged?.phone).toBe("5555555555");
    });
});

describe("announcements", () => {
    it("creates company announcements, marks read, and counts unread", async () => {
        const hr = await person({ firstName: "Saurabh" }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes", departmentId: fx.engineering.id });

        const created = await createAnnouncement({
            actor: hr.actor,
            input: createAnnouncementSchema.parse({
                title: "Hello",
                body: "Welcome aboard",
                scope: "COMPANY",
            }),
        });
        expect(created.isActive).toBe(true);

        const unread = await getAnnouncementUnreadCount({ actor: worker.actor });
        expect(unread.unread).toBeGreaterThanOrEqual(1);

        await openAnnouncement({ actor: worker.actor, announcementId: created.id });
        const after = await getAnnouncementUnreadCount({ actor: worker.actor });
        expect(after.unread).toBe(0);

        const listed = await listAnnouncements({ actor: worker.actor, filter: { page: 1, pageSize: 10 } });
        expect(listed.items.some((item) => item.id === created.id && item.isRead)).toBe(true);
    });
});

describe("company calendar", () => {
    it("creates and deletes company events visible on the month view", async () => {
        const hr = await person({ firstName: "Saurabh" }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });

        const event = await createCompanyEvent({
            actor: hr.actor,
            input: createCompanyEventSchema.parse({
                title: "Town hall",
                description: "All hands",
                startDate: "2026-12-15",
                endDate: "2026-12-15",
                scope: "COMPANY",
            }),
        });

        const month = await getCompanyCalendarMonth({
            actor: worker.actor,
            input: { month: "2026-12" },
        });
        expect(month.events.map((item) => item.id)).toContain(event.id);

        await removeCompanyEvent({ actor: hr.actor, eventId: event.id });
        const after = await getCompanyCalendarMonth({
            actor: worker.actor,
            input: { month: "2026-12" },
        });
        expect(after.events.map((item) => item.id)).not.toContain(event.id);

        const logs = await listAuditLogs({ offset: 0, limit: 20 });
        expect(logs.items.map((log) => log.action)).toEqual(
            expect.arrayContaining(["COMPANY_EVENT_CREATED", "COMPANY_EVENT_DELETED"]),
        );
    });
});
