import "server-only";
import { randomUUID } from "node:crypto";
import { PostgresError } from "postgres";
import {
    DEFAULT_PAYSLIP_CURRENCY,
    MAX_PAYSLIP_FILE_BYTES,
    PAYSLIP_CONTENT_TYPE,
    type PayslipStatus,
} from "@/features/payroll/constants";
import type {
    CreatePayrollPeriodData,
    ListMyPayslipsInput,
    ListPayrollPeriodsInput,
    ListPeriodPayslipsInput,
    UpsertPayslipData,
} from "@/features/payroll/schemas";
import { buildPayrollPeriodLabel } from "@/features/payroll/utils/payroll-format";
import { AppError, ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { db } from "@/server/database/client";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import { findEmployeeById } from "@/server/database/data-store/employees";
import { findDepartmentById, findDesignationById } from "@/server/database/data-store/organization";
import {
    findLatestPublishedPayslipForEmployee,
    findPayrollPeriodById,
    findPayrollPeriodByIdForUpdate,
    findPayslipByEmployeePeriodForUpdate,
    findPayslipById,
    findPayslipByIdForUpdate,
    insertPayrollPeriod,
    insertPayslip,
    listPayrollPeriodRows,
    listPayslipsForEmployee,
    listPayslipsForPeriod,
    updatePayrollPeriodRow,
    updatePayslipRow,
    type PayrollPeriodRecord,
    type PayslipListRow,
    type PayslipRecord,
} from "@/server/database/data-store/payroll";
import { diffChanges } from "@/server/services/audit-utils";
import { buildPayslipFileName, generatePayslipPdf } from "@/server/services/payslip-pdf";
import { getLocalStorage } from "@/server/storage/local-storage";

type Clock = { now?: Date };

const isUniqueViolation = (error: unknown): boolean => {
    let current: unknown = error;
    for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
        if (current instanceof PostgresError && current.code === "23505") return true;
        const code = (current as { code?: string }).code;
        if (code === "23505") return true;
        current = (current as { cause?: unknown }).cause;
    }
    return false;
};

function requireEmployeeId(actor: Actor): string {
    if (!actor.employeeId) throw new ForbiddenError("No employee record is linked to your account.");
    return actor.employeeId;
}

function requireManage(actor: Actor) {
    if (!actor.permissions.has("payroll:manage")) {
        throw new ForbiddenError("Only payroll administrators can manage payroll.");
    }
}

function requirePublish(actor: Actor) {
    if (!actor.permissions.has("payroll:publish")) {
        throw new ForbiddenError("Only payroll administrators can publish payslips.");
    }
}

function displayName(firstName: string, lastName: string | null): string {
    return lastName ? `${firstName} ${lastName}` : firstName;
}

function toPeriodView(period: PayrollPeriodRecord) {
    const { createdAt: _c, updatedAt: _u, ...rest } = period;
    return rest;
}

function amountsFrom(record: PayslipRecord | PayslipListRow) {
    return {
        currency: record.currency,
        gross: Number(record.gross),
        net: Number(record.net),
        basic: Number(record.basic),
        hra: Number(record.hra),
        allowances: Number(record.allowances),
        deductions: Number(record.deductions),
        bonus: Number(record.bonus),
        exGratia: Number(record.exGratia),
        notes: record.notes,
    };
}

function toPayslipView(row: PayslipListRow | (PayslipRecord & Partial<PayslipListRow>), includeFileMeta = true) {
    return {
        id: row.id,
        employeeId: row.employeeId,
        periodId: row.periodId,
        status: row.status as PayslipStatus,
        ...amountsFrom(row),
        fileName: includeFileMeta ? row.fileName : undefined,
        fileSize: includeFileMeta ? row.fileSize : undefined,
        contentType: includeFileMeta ? row.contentType : undefined,
        publishedAt: row.publishedAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        employeeName:
            row.employeeFirstName !== undefined
                ? displayName(row.employeeFirstName, row.employeeLastName ?? null)
                : undefined,
        employeeCode: row.employeeCode,
        period: {
            year: row.periodYear!,
            month: row.periodMonth!,
            label: row.periodLabel!,
            status: row.periodStatus!,
        },
    };
}

export type PayrollPeriodView = ReturnType<typeof toPeriodView>;
export type PayslipView = ReturnType<typeof toPayslipView>;

export type PayslipFileInput = {
    buffer: Buffer;
    fileName: string;
    contentType: string;
    size: number;
};

/** Validates PDF MIME + magic bytes and size. */
export function assertValidPayslipPdf(file: PayslipFileInput) {
    if (file.size <= 0 || file.buffer.byteLength <= 0) {
        throw new AppError("VALIDATION", "Choose a PDF file to upload.");
    }
    if (file.size > MAX_PAYSLIP_FILE_BYTES || file.buffer.byteLength > MAX_PAYSLIP_FILE_BYTES) {
        throw new AppError("VALIDATION", "Payslip PDFs must be 5 MB or smaller.");
    }
    const mime = file.contentType.toLowerCase().split(";")[0]?.trim() ?? "";
    if (mime !== PAYSLIP_CONTENT_TYPE) {
        throw new AppError("VALIDATION", "Only PDF payslips are accepted.");
    }
    const header = file.buffer.subarray(0, 4).toString("ascii");
    if (header !== "%PDF") {
        throw new AppError("VALIDATION", "The file is not a valid PDF.");
    }
    const safeName = file.fileName
        .trim()
        .replace(/[^\w.\- ()[\]]+/g, "_")
        .slice(0, 180);
    if (!safeName.toLowerCase().endsWith(".pdf")) {
        throw new AppError("VALIDATION", "The file name must end with .pdf.");
    }
    return safeName || "payslip.pdf";
}

function buildFileKey(employeeId: string, periodId: string) {
    return `payslips/${employeeId}/${periodId}/${randomUUID()}.pdf`;
}

// ---------------------------------------------------------------- periods

export async function listPayrollPeriods({ actor, filter = {} }: { actor: Actor; filter?: ListPayrollPeriodsInput }) {
    if (!actor.permissions.has("payroll:manage") && !actor.permissions.has("payroll:view:self")) {
        throw new ForbiddenError("You cannot list payroll periods.");
    }
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listPayrollPeriodRows({
        status: filter.status,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map(toPeriodView),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function createPayrollPeriod({ actor, input }: { actor: Actor; input: CreatePayrollPeriodData }) {
    requireManage(actor);
    const label = buildPayrollPeriodLabel(input.year, input.month);
    try {
        const period = await insertPayrollPeriod({
            year: input.year,
            month: input.month,
            label,
            status: "OPEN",
        });
        await writeAuditLog({
            actorUserId: actor.userId,
            action: "PAYROLL_PERIOD_CREATED",
            entityType: "payroll_period",
            entityId: period.id,
            after: { year: period.year, month: period.month, label: period.label, status: period.status },
        });
        return toPeriodView(period);
    } catch (error) {
        if (isUniqueViolation(error)) {
            throw new ConflictError(`A payroll period for ${label} already exists.`);
        }
        throw error;
    }
}

export async function closePayrollPeriod({ actor, periodId }: { actor: Actor; periodId: string }) {
    requireManage(actor);
    return db.transaction(async (tx) => {
        const period = await findPayrollPeriodByIdForUpdate(periodId, tx);
        if (!period) throw new NotFoundError("Payroll period not found.");
        if (period.status === "CLOSED") return toPeriodView(period);

        const updated = await updatePayrollPeriodRow(periodId, { status: "CLOSED" }, tx);
        if (!updated) throw new NotFoundError("Payroll period not found.");
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "PAYROLL_PERIOD_CLOSED",
                entityType: "payroll_period",
                entityId: period.id,
                before: { status: period.status },
                after: { status: "CLOSED" },
            },
            tx,
        );
        return toPeriodView(updated);
    });
}

// ---------------------------------------------------------------- payslips (admin)

export async function upsertPayslip({ actor, input }: { actor: Actor; input: UpsertPayslipData }) {
    requireManage(actor);
    const employee = await findEmployeeById(input.employeeId);
    if (!employee || employee.status === "EXITED") {
        throw new NotFoundError("Employee not found.");
    }

    const periodPreview = await findPayrollPeriodById(input.periodId);
    if (!periodPreview) throw new NotFoundError("Payroll period not found.");

    const department = employee.departmentId ? await findDepartmentById(employee.departmentId) : null;
    const designation = employee.designationId ? await findDesignationById(employee.designationId) : null;
    const pdfBuffer = await generatePayslipPdf({
        employee: {
            employeeCode: employee.employeeCode,
            fullName: displayName(employee.firstName, employee.lastName),
            departmentName: department?.name ?? null,
            designationName: designation?.name ?? null,
            city: employee.city,
            workLocation: employee.workLocation,
        },
        period: {
            year: periodPreview.year,
            month: periodPreview.month,
            label: periodPreview.label,
        },
        amounts: {
            currency: input.currency || DEFAULT_PAYSLIP_CURRENCY,
            gross: input.gross,
            net: input.net,
            basic: input.basic,
            hra: input.hra,
            allowances: input.allowances,
            deductions: input.deductions,
            bonus: input.bonus,
            exGratia: input.exGratia,
            notes: input.notes,
        },
    });
    const fileName = buildPayslipFileName(employee.employeeCode, periodPreview.year, periodPreview.month);
    const safeName = assertValidPayslipPdf({
        buffer: pdfBuffer,
        fileName,
        contentType: PAYSLIP_CONTENT_TYPE,
        size: pdfBuffer.byteLength,
    });

    const storage = getLocalStorage();
    let previousFileKey: string | null = null;
    let newFileKey: string | null = null;

    try {
        const result = await db.transaction(async (tx) => {
            const period = await findPayrollPeriodByIdForUpdate(input.periodId, tx);
            if (!period) throw new NotFoundError("Payroll period not found.");
            if (period.status !== "OPEN") {
                throw new ConflictError(
                    "This payroll period is closed. Re-open is not supported; create a new period.",
                );
            }

            const existing = await findPayslipByEmployeePeriodForUpdate(input.employeeId, input.periodId, tx);
            if (existing?.status === "PUBLISHED") {
                throw new ConflictError("Unpublish the payslip before replacing the draft.");
            }

            newFileKey = buildFileKey(input.employeeId, input.periodId);
            await storage.put(newFileKey, pdfBuffer);

            const amounts = {
                currency: input.currency || DEFAULT_PAYSLIP_CURRENCY,
                gross: input.gross,
                net: input.net,
                basic: input.basic,
                hra: input.hra,
                allowances: input.allowances,
                deductions: input.deductions,
                bonus: input.bonus,
                exGratia: input.exGratia,
                notes: input.notes,
                fileKey: newFileKey,
                fileName: safeName,
                fileSize: pdfBuffer.byteLength,
                contentType: PAYSLIP_CONTENT_TYPE,
                uploadedByUserId: actor.userId,
                status: "DRAFT" as const,
            };

            if (existing) {
                previousFileKey = existing.fileKey;
                const updated = await updatePayslipRow(existing.id, amounts, tx);
                if (!updated) throw new NotFoundError("Payslip not found.");
                const changes = diffChanges(
                    {
                        ...amountsFrom(existing),
                        fileName: existing.fileName,
                        fileSize: existing.fileSize,
                    },
                    {
                        ...amountsFrom(updated),
                        fileName: updated.fileName,
                        fileSize: updated.fileSize,
                    },
                );
                await writeAuditLog(
                    {
                        actorUserId: actor.userId,
                        action: "PAYSLIP_UPDATED",
                        entityType: "payslip",
                        entityId: updated.id,
                        before: changes.before,
                        after: changes.after,
                    },
                    tx,
                );
                return { payslip: updated, created: false as const };
            }

            const created = await insertPayslip(
                {
                    employeeId: input.employeeId,
                    periodId: input.periodId,
                    ...amounts,
                },
                tx,
            );
            await writeAuditLog(
                {
                    actorUserId: actor.userId,
                    action: "PAYSLIP_UPLOADED",
                    entityType: "payslip",
                    entityId: created.id,
                    after: {
                        employeeId: created.employeeId,
                        periodId: created.periodId,
                        status: created.status,
                        ...amountsFrom(created),
                        fileName: created.fileName,
                        fileSize: created.fileSize,
                    },
                },
                tx,
            );
            return { payslip: created, created: true as const };
        });

        if (previousFileKey && previousFileKey !== newFileKey) {
            await storage.delete(previousFileKey).catch(() => undefined);
        }

        const period = await findPayrollPeriodById(result.payslip.periodId);
        return {
            ...toPayslipView({
                ...result.payslip,
                employeeFirstName: employee.firstName,
                employeeLastName: employee.lastName,
                employeeCode: employee.employeeCode,
                periodYear: period!.year,
                periodMonth: period!.month,
                periodLabel: period!.label,
                periodStatus: period!.status,
            }),
            created: result.created,
        };
    } catch (error) {
        if (newFileKey) await storage.delete(newFileKey).catch(() => undefined);
        if (isUniqueViolation(error)) {
            throw new ConflictError("A payslip for this employee and period already exists.");
        }
        throw error;
    }
}

export async function publishPayslip({
    actor,
    payslipId,
    now = new Date(),
}: { actor: Actor; payslipId: string } & Clock) {
    requirePublish(actor);
    return db.transaction(async (tx) => {
        const payslip = await findPayslipByIdForUpdate(payslipId, tx);
        if (!payslip) throw new NotFoundError("Payslip not found.");

        const period = await findPayrollPeriodByIdForUpdate(payslip.periodId, tx);
        if (!period) throw new NotFoundError("Payroll period not found.");

        if (payslip.status === "PUBLISHED") {
            return toPayslipView({
                ...payslip,
                periodYear: period.year,
                periodMonth: period.month,
                periodLabel: period.label,
                periodStatus: period.status,
                employeeFirstName: "",
                employeeLastName: null,
                employeeCode: "",
            });
        }

        const updated = await updatePayslipRow(
            payslipId,
            {
                status: "PUBLISHED",
                publishedAt: now,
                publishedByUserId: actor.userId,
            },
            tx,
        );
        if (!updated) throw new NotFoundError("Payslip not found.");
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "PAYSLIP_PUBLISHED",
                entityType: "payslip",
                entityId: updated.id,
                before: { status: payslip.status },
                after: { status: "PUBLISHED", publishedAt: now.toISOString() },
            },
            tx,
        );
        return toPayslipView({
            ...updated,
            periodYear: period.year,
            periodMonth: period.month,
            periodLabel: period.label,
            periodStatus: period.status,
            employeeFirstName: "",
            employeeLastName: null,
            employeeCode: "",
        });
    });
}

export async function unpublishPayslip({ actor, payslipId }: { actor: Actor; payslipId: string }) {
    requirePublish(actor);
    return db.transaction(async (tx) => {
        const payslip = await findPayslipByIdForUpdate(payslipId, tx);
        if (!payslip) throw new NotFoundError("Payslip not found.");

        const period = await findPayrollPeriodByIdForUpdate(payslip.periodId, tx);
        if (!period) throw new NotFoundError("Payroll period not found.");
        if (period.status !== "OPEN") {
            throw new ConflictError("Cannot unpublish a payslip while its period is closed.");
        }
        if (payslip.status === "DRAFT") {
            return toPayslipView({
                ...payslip,
                periodYear: period.year,
                periodMonth: period.month,
                periodLabel: period.label,
                periodStatus: period.status,
                employeeFirstName: "",
                employeeLastName: null,
                employeeCode: "",
            });
        }

        const updated = await updatePayslipRow(
            payslipId,
            {
                status: "DRAFT",
                publishedAt: null,
                publishedByUserId: null,
            },
            tx,
        );
        if (!updated) throw new NotFoundError("Payslip not found.");
        await writeAuditLog(
            {
                actorUserId: actor.userId,
                action: "PAYSLIP_UNPUBLISHED",
                entityType: "payslip",
                entityId: updated.id,
                before: { status: payslip.status },
                after: { status: "DRAFT" },
            },
            tx,
        );
        return toPayslipView({
            ...updated,
            periodYear: period.year,
            periodMonth: period.month,
            periodLabel: period.label,
            periodStatus: period.status,
            employeeFirstName: "",
            employeeLastName: null,
            employeeCode: "",
        });
    });
}

export async function listPeriodPayslips({ actor, filter }: { actor: Actor; filter: ListPeriodPayslipsInput }) {
    requireManage(actor);
    const { page, pageSize, offset } = normalizePagination(filter);
    const period = await findPayrollPeriodById(filter.periodId);
    if (!period) throw new NotFoundError("Payroll period not found.");

    const { items, total } = await listPayslipsForPeriod({
        periodId: filter.periodId,
        status: filter.status,
        offset,
        limit: pageSize,
    });
    return {
        period: toPeriodView(period),
        items: items.map((item) => toPayslipView(item)),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function getPayslipForAdmin({ actor, payslipId }: { actor: Actor; payslipId: string }) {
    if (!actor.permissions.has("payroll:manage") && !actor.permissions.has("payroll:view:all")) {
        throw new ForbiddenError("You cannot view this payslip.");
    }
    const payslip = await findPayslipById(payslipId);
    if (!payslip) throw new NotFoundError("Payslip not found.");
    const period = await findPayrollPeriodById(payslip.periodId);
    if (!period) throw new NotFoundError("Payroll period not found.");
    const employee = await findEmployeeById(payslip.employeeId);
    if (!employee) throw new NotFoundError("Employee not found.");
    return toPayslipView({
        ...payslip,
        employeeFirstName: employee.firstName,
        employeeLastName: employee.lastName,
        employeeCode: employee.employeeCode,
        periodYear: period.year,
        periodMonth: period.month,
        periodLabel: period.label,
        periodStatus: period.status,
    });
}

// ---------------------------------------------------------------- employee views

export async function listMyPayslips({ actor, filter = {} }: { actor: Actor; filter?: ListMyPayslipsInput }) {
    const employeeId = requireEmployeeId(actor);
    if (!actor.permissions.has("payroll:view:self")) {
        throw new ForbiddenError("You cannot view payslips.");
    }
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listPayslipsForEmployee({
        employeeId,
        status: "PUBLISHED",
        year: filter.year,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map((item) => toPayslipView(item)),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function getMyPayslip({ actor, payslipId }: { actor: Actor; payslipId: string }) {
    const employeeId = requireEmployeeId(actor);
    if (!actor.permissions.has("payroll:view:self")) {
        throw new ForbiddenError("You cannot view payslips.");
    }
    const payslip = await findPayslipById(payslipId);
    if (!payslip || payslip.employeeId !== employeeId || payslip.status !== "PUBLISHED") {
        throw new NotFoundError("Payslip not found.");
    }
    const period = await findPayrollPeriodById(payslip.periodId);
    if (!period) throw new NotFoundError("Payslip not found.");
    const employee = await findEmployeeById(employeeId);
    return toPayslipView({
        ...payslip,
        employeeFirstName: employee?.firstName ?? "",
        employeeLastName: employee?.lastName ?? null,
        employeeCode: employee?.employeeCode ?? "",
        periodYear: period.year,
        periodMonth: period.month,
        periodLabel: period.label,
        periodStatus: period.status,
    });
}

export async function getPayrollSnapshot({ actor }: { actor: Actor }) {
    if (!actor.employeeId || !actor.permissions.has("payroll:view:self")) {
        return { latest: null as PayslipView | null };
    }
    const latest = await findLatestPublishedPayslipForEmployee(actor.employeeId);
    return { latest: latest ? toPayslipView(latest) : null };
}

export async function downloadPayslip({
    actor,
    payslipId,
}: {
    actor: Actor;
    payslipId: string;
}): Promise<{ buffer: Buffer; fileName: string; contentType: string }> {
    const payslip = await findPayslipById(payslipId);
    if (!payslip) throw new NotFoundError("Payslip not found.");

    const canViewAll = actor.permissions.has("payroll:view:all") || actor.permissions.has("payroll:manage");
    const isOwn = actor.employeeId === payslip.employeeId;

    if (canViewAll) {
        // Payroll admin may download drafts and published slips.
    } else if (isOwn && actor.permissions.has("payroll:view:self") && payslip.status === "PUBLISHED") {
        // Employee: own published only.
    } else {
        throw new ForbiddenError("You cannot download this payslip.");
    }

    const buffer = await getLocalStorage().get(payslip.fileKey);
    await writeAuditLog({
        actorUserId: actor.userId,
        action: "PAYSLIP_DOWNLOADED",
        entityType: "payslip",
        entityId: payslip.id,
        after: { fileName: payslip.fileName, status: payslip.status },
    });

    return {
        buffer,
        fileName: payslip.fileName,
        contentType: payslip.contentType || PAYSLIP_CONTENT_TYPE,
    };
}
