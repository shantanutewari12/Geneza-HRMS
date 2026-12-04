import "server-only";
import { randomUUID } from "node:crypto";
import { GENDER_LABELS, getEmployeeFullName, type Gender } from "@/features/employees/constants";
import { ALLOWED_PHOTO_CONTENT_TYPES, MAX_PHOTO_FILE_BYTES } from "@/features/id-card/constants";
import type { updateBloodGroupSchema, uploadEmployeePhotoSchema } from "@/features/id-card/schemas";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Actor } from "@/server/access-control/actor";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { findEmployeeById, updateEmployeeRow } from "@/server/database/data-store/employees";
import { findIdCardEmployee } from "@/server/database/data-store/self-service";
import { buildIdCardFileName, generateIdCardPdf } from "@/server/services/id-card-pdf";
import { assertValidImageFile, decodeBase64File } from "@/server/storage/file-validation";
import { getLocalStorage } from "@/server/storage/local-storage";
import type { z } from "zod";

type UpdateBloodGroupData = z.output<typeof updateBloodGroupSchema>;
type UploadEmployeePhotoData = z.output<typeof uploadEmployeePhotoSchema>;

export type IdCardView = {
    employeeId: string;
    employeeCode: string;
    fullName: string;
    genderLabel: string | null;
    bloodGroup: string | null;
    departmentName: string | null;
    designationName: string | null;
    phone: string | null;
    hasPhoto: boolean;
    photoUrl: string | null;
};

function requireEmployeeId(actor: Actor): string {
    if (!actor.employeeId) throw new ForbiddenError("No employee record is linked to your account.");
    return actor.employeeId;
}

function canViewEmployeeCard(actor: Actor, employeeId: string) {
    if (actor.employeeId === employeeId && actor.permissions.has("employee:view:self")) return true;
    if (actor.permissions.has("employee:manage") || actor.permissions.has("employee:view:all")) return true;
    return false;
}

function toView(row: NonNullable<Awaited<ReturnType<typeof findIdCardEmployee>>>): IdCardView {
    return {
        employeeId: row.id,
        employeeCode: row.employeeCode,
        fullName: getEmployeeFullName(row),
        genderLabel: row.gender ? GENDER_LABELS[row.gender as Gender] : null,
        bloodGroup: row.bloodGroup,
        departmentName: row.departmentName,
        designationName: row.designationName,
        phone: row.phone,
        hasPhoto: Boolean(row.photoFileKey),
        photoUrl: row.photoFileKey ? `/api/id-card/photo/${row.id}` : null,
    };
}

export async function getMyIdCard({ actor }: { actor: Actor }): Promise<IdCardView> {
    const employeeId = requireEmployeeId(actor);
    if (!actor.permissions.has("employee:view:self")) {
        throw new ForbiddenError("You cannot view an ID card.");
    }
    const row = await findIdCardEmployee(employeeId);
    if (!row) throw new NotFoundError("Employee record not found.");
    return toView(row);
}

export async function getEmployeeIdCard({
    actor,
    employeeId,
}: {
    actor: Actor;
    employeeId: string;
}): Promise<IdCardView> {
    if (!canViewEmployeeCard(actor, employeeId)) {
        throw new ForbiddenError("You cannot view this ID card.");
    }
    const row = await findIdCardEmployee(employeeId);
    if (!row) throw new NotFoundError("Employee record not found.");
    return toView(row);
}

export async function updateEmployeeBloodGroup({ actor, input }: { actor: Actor; input: UpdateBloodGroupData }) {
    if (!actor.permissions.has("employee:manage")) {
        throw new ForbiddenError("Only HR can update blood group.");
    }
    const existing = await findEmployeeById(input.employeeId);
    if (!existing) throw new NotFoundError("Employee record not found.");

    const updated = await updateEmployeeRow(input.employeeId, { bloodGroup: input.bloodGroup });
    if (!updated) throw new NotFoundError("Employee record not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "EMPLOYEE_BLOOD_GROUP_UPDATED",
        entityType: "employee",
        entityId: input.employeeId,
        before: { bloodGroup: existing.bloodGroup },
        after: { bloodGroup: updated.bloodGroup },
    });
    return toView((await findIdCardEmployee(input.employeeId))!);
}

export async function uploadEmployeePhoto({ actor, input }: { actor: Actor; input: UploadEmployeePhotoData }) {
    if (!actor.permissions.has("employee:manage")) {
        throw new ForbiddenError("Only HR can upload employee photos.");
    }
    const existing = await findEmployeeById(input.employeeId);
    if (!existing) throw new NotFoundError("Employee record not found.");

    const buffer = decodeBase64File(input.fileBase64);
    const { contentType } = assertValidImageFile(
        {
            buffer,
            fileName: input.fileName,
            contentType: input.contentType,
            size: buffer.byteLength,
        },
        { maxBytes: MAX_PHOTO_FILE_BYTES, allowedMimes: ALLOWED_PHOTO_CONTENT_TYPES },
    );

    const extension = contentType === "image/png" ? "png" : "jpg";
    const fileKey = `photos/${input.employeeId}/${randomUUID()}.${extension}`;
    const storage = getLocalStorage();
    const previousKey = existing.photoFileKey;

    await storage.put(fileKey, buffer);
    try {
        const updated = await updateEmployeeRow(input.employeeId, {
            photoFileKey: fileKey,
            photoContentType: contentType,
            photoFileSize: buffer.byteLength,
            photoUpdatedAt: new Date(),
        });
        if (!updated) throw new NotFoundError("Employee record not found.");

        await writeAuditLog({
            actorUserId: actor.userId,
            action: "EMPLOYEE_PHOTO_UPDATED",
            entityType: "employee",
            entityId: input.employeeId,
            after: { photoFileKey: fileKey, photoContentType: contentType, photoFileSize: buffer.byteLength },
        });

        if (previousKey && previousKey !== fileKey) {
            await storage.delete(previousKey).catch(() => undefined);
        }
        return toView((await findIdCardEmployee(input.employeeId))!);
    } catch (error) {
        await storage.delete(fileKey).catch(() => undefined);
        throw error;
    }
}

async function buildPdfForEmployee(employeeId: string) {
    const row = await findIdCardEmployee(employeeId);
    if (!row) throw new NotFoundError("Employee record not found.");

    let photoBuffer: Buffer | null = null;
    if (row.photoFileKey) {
        try {
            photoBuffer = await getLocalStorage().get(row.photoFileKey);
        } catch {
            photoBuffer = null;
        }
    }

    const buffer = await generateIdCardPdf({
        employeeCode: row.employeeCode,
        fullName: getEmployeeFullName(row),
        genderLabel: row.gender ? GENDER_LABELS[row.gender as Gender] : null,
        bloodGroup: row.bloodGroup,
        departmentName: row.departmentName,
        designationName: row.designationName,
        phone: row.phone,
        photoBuffer,
        photoContentType: row.photoContentType,
    });

    return { buffer, fileName: buildIdCardFileName(row.employeeCode) };
}

export async function downloadMyIdCard({
    actor,
}: {
    actor: Actor;
}): Promise<{ buffer: Buffer; fileName: string; contentType: string }> {
    const employeeId = requireEmployeeId(actor);
    if (!actor.permissions.has("employee:view:self")) {
        throw new ForbiddenError("You cannot download an ID card.");
    }
    const { buffer, fileName } = await buildPdfForEmployee(employeeId);
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "ID_CARD_DOWNLOADED",
        entityType: "employee",
        entityId: employeeId,
        after: { fileName },
    });
    return { buffer, fileName, contentType: "application/pdf" };
}

export async function downloadEmployeeIdCard({
    actor,
    employeeId,
}: {
    actor: Actor;
    employeeId: string;
}): Promise<{ buffer: Buffer; fileName: string; contentType: string }> {
    if (!canViewEmployeeCard(actor, employeeId)) {
        throw new ForbiddenError("You cannot download this ID card.");
    }
    const { buffer, fileName } = await buildPdfForEmployee(employeeId);
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "ID_CARD_DOWNLOADED",
        entityType: "employee",
        entityId: employeeId,
        after: { fileName },
    });
    return { buffer, fileName, contentType: "application/pdf" };
}

export async function getEmployeePhoto({
    actor,
    employeeId,
}: {
    actor: Actor;
    employeeId: string;
}): Promise<{ buffer: Buffer; contentType: string }> {
    if (!canViewEmployeeCard(actor, employeeId)) {
        throw new ForbiddenError("You cannot view this photo.");
    }
    const employee = await findEmployeeById(employeeId);
    if (!employee?.photoFileKey) throw new NotFoundError("Photo not found.");
    const buffer = await getLocalStorage().get(employee.photoFileKey);
    return { buffer, contentType: employee.photoContentType || "image/jpeg" };
}
