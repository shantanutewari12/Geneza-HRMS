import "server-only";
import { randomUUID } from "node:crypto";
import {
    ALLOWED_DOCUMENT_CONTENT_TYPES,
    DOCUMENT_CATEGORY_LABELS,
    MAX_DOCUMENT_FILE_BYTES,
    type DocumentCategory,
} from "@/features/documents/constants";
import type { listDocumentsSchema, uploadDocumentSchema } from "@/features/documents/schemas";
import { getEmployeeFullName } from "@/features/employees/constants";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { findEmployeeById } from "@/server/database/data-store/employees";
import {
    deleteEmployeeDocument,
    findEmployeeDocumentById,
    insertEmployeeDocument,
    listEmployeeDocuments,
} from "@/server/database/data-store/self-service";
import { assertValidDocumentFile, decodeBase64File } from "@/server/storage/file-validation";
import { getLocalStorage } from "@/server/storage/local-storage";
import type { z } from "zod";

type ListDocumentsInput = z.output<typeof listDocumentsSchema>;
type UploadDocumentData = z.output<typeof uploadDocumentSchema>;

export type DocumentView = {
    id: string;
    employeeId: string;
    category: DocumentCategory;
    categoryLabel: string;
    title: string;
    fileName: string;
    fileSize: number;
    contentType: string;
    notes: string | null;
    createdAt: string;
    uploadedByUserId: string;
};

function requireEmployeeId(actor: Actor): string {
    if (!actor.employeeId) throw new ForbiddenError("No employee record is linked to your account.");
    return actor.employeeId;
}

function canManageDocuments(actor: Actor) {
    return actor.permissions.has("document:manage");
}

function toView(row: {
    id: string;
    employeeId: string;
    category: DocumentCategory;
    title: string;
    fileName: string;
    fileSize: number;
    contentType: string;
    notes: string | null;
    createdAt: Date;
    uploadedByUserId: string;
}): DocumentView {
    return {
        id: row.id,
        employeeId: row.employeeId,
        category: row.category,
        categoryLabel: DOCUMENT_CATEGORY_LABELS[row.category],
        title: row.title,
        fileName: row.fileName,
        fileSize: row.fileSize,
        contentType: row.contentType,
        notes: row.notes,
        createdAt: row.createdAt.toISOString(),
        uploadedByUserId: row.uploadedByUserId,
    };
}

function resolveTargetEmployeeId(actor: Actor, requested?: string | null) {
    if (canManageDocuments(actor)) {
        if (!requested) throw new ForbiddenError("Choose an employee.");
        return requested;
    }
    const selfId = requireEmployeeId(actor);
    if (requested && requested !== selfId) {
        throw new ForbiddenError("You can only manage your own documents.");
    }
    return selfId;
}

export async function listDocuments({ actor, filter }: { actor: Actor; filter: ListDocumentsInput }) {
    const { page, pageSize, offset } = normalizePagination(filter);
    const employeeId = canManageDocuments(actor)
        ? (filter.employeeId ?? requireEmployeeId(actor))
        : requireEmployeeId(actor);

    if (!canManageDocuments(actor) && filter.employeeId && filter.employeeId !== employeeId) {
        throw new ForbiddenError("You can only list your own documents.");
    }

    const { items, total } = await listEmployeeDocuments({
        employeeId,
        category: filter.category,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map(toView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
        employeeId,
    };
}

export async function uploadDocument({ actor, input }: { actor: Actor; input: UploadDocumentData }) {
    const employeeId = resolveTargetEmployeeId(actor, input.employeeId);
    const employee = await findEmployeeById(employeeId);
    if (!employee) throw new NotFoundError("Employee record not found.");

    const buffer = decodeBase64File(input.fileBase64);
    const { safeName, contentType, extension } = assertValidDocumentFile(
        {
            buffer,
            fileName: input.fileName,
            contentType: input.contentType,
            size: buffer.byteLength,
        },
        { maxBytes: MAX_DOCUMENT_FILE_BYTES, allowedMimes: ALLOWED_DOCUMENT_CONTENT_TYPES },
    );

    const fileKey = `documents/${employeeId}/${randomUUID()}${extension}`;
    const storage = getLocalStorage();
    await storage.put(fileKey, buffer);

    try {
        const row = await insertEmployeeDocument({
            employeeId,
            category: input.category,
            title: input.title,
            fileKey,
            fileName: safeName,
            fileSize: buffer.byteLength,
            contentType,
            uploadedByUserId: actor.userId,
            notes: input.notes,
        });

        await writeAuditLog({
            actorUserId: actor.userId,
            action: "DOCUMENT_UPLOADED",
            entityType: "employee_document",
            entityId: row.id,
            after: {
                employeeId,
                employeeName: getEmployeeFullName(employee),
                category: row.category,
                title: row.title,
                fileName: row.fileName,
                fileSize: row.fileSize,
            },
        });
        return toView(row);
    } catch (error) {
        await storage.delete(fileKey).catch(() => undefined);
        throw error;
    }
}

export async function deleteDocument({ actor, documentId }: { actor: Actor; documentId: string }) {
    if (!canManageDocuments(actor)) {
        throw new ForbiddenError("Only HR can delete documents.");
    }
    const existing = await findEmployeeDocumentById(documentId);
    if (!existing) throw new NotFoundError("Document not found.");

    const deleted = await deleteEmployeeDocument(documentId);
    if (!deleted) throw new NotFoundError("Document not found.");

    await getLocalStorage()
        .delete(existing.fileKey)
        .catch(() => undefined);
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "DOCUMENT_DELETED",
        entityType: "employee_document",
        entityId: documentId,
        before: {
            employeeId: existing.employeeId,
            title: existing.title,
            fileName: existing.fileName,
            category: existing.category,
        },
    });
    return { documentId };
}

export async function downloadDocument({
    actor,
    documentId,
}: {
    actor: Actor;
    documentId: string;
}): Promise<{ buffer: Buffer; fileName: string; contentType: string }> {
    const doc = await findEmployeeDocumentById(documentId);
    if (!doc) throw new NotFoundError("Document not found.");

    const isOwn = actor.employeeId === doc.employeeId;
    if (!isOwn && !canManageDocuments(actor)) {
        throw new ForbiddenError("You cannot download this document.");
    }
    if (isOwn && !actor.permissions.has("employee:view:self") && !canManageDocuments(actor)) {
        throw new ForbiddenError("You cannot download this document.");
    }

    const buffer = await getLocalStorage().get(doc.fileKey);
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "DOCUMENT_DOWNLOADED",
        entityType: "employee_document",
        entityId: doc.id,
        after: { fileName: doc.fileName, employeeId: doc.employeeId },
    });
    return { buffer, fileName: doc.fileName, contentType: doc.contentType };
}
