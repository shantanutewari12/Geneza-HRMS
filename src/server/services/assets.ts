import "server-only";
import type {
    assignAssetSchema,
    createAssetSchema,
    listAssetsSchema,
    listMyAssetsSchema,
    returnAssetSchema,
    updateAssetSchema,
} from "@/features/assets/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import {
    countOpenAssignmentsForEmployee,
    findAssetById,
    findAssetByTag,
    findAssignmentById,
    findOpenAssignmentForAsset,
    insertAsset,
    insertAssetAssignment,
    listAssignmentsForEmployee,
    listAssets,
    returnAssetAssignment,
    updateAssetRow,
} from "@/server/database/data-store/assets";
import { findEmployeeById } from "@/server/database/data-store/employees";
import { db } from "@/server/database/client";
import type { z } from "zod";

type CreateData = z.output<typeof createAssetSchema>;
type UpdateData = z.output<typeof updateAssetSchema>;
type ListMineInput = z.output<typeof listMyAssetsSchema>;
type ListInput = z.output<typeof listAssetsSchema>;
type AssignData = z.output<typeof assignAssetSchema>;
type ReturnData = z.output<typeof returnAssetSchema>;

function canViewSelf(actor: Actor) {
    return actor.permissions.has("asset:view:self") || actor.permissions.has("asset:manage");
}

function canManage(actor: Actor) {
    return actor.permissions.has("asset:manage");
}

export async function listMyAssets({ actor, filter }: { actor: Actor; filter: ListMineInput }) {
    if (!canViewSelf(actor)) throw new ForbiddenError("You cannot view assets.");
    if (!actor.employeeId) throw new ForbiddenError("An employee profile is required.");
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listAssignmentsForEmployee({
        employeeId: actor.employeeId,
        currentOnly: filter.currentOnly,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map((item) => ({
            assignmentId: item.assignmentId,
            assetId: item.assetId,
            assetTag: item.assetTag,
            name: item.name,
            category: item.category,
            serialNumber: item.serialNumber,
            status: item.status,
            assignedAt: item.assignedAt.toISOString(),
            returnedAt: item.returnedAt?.toISOString() ?? null,
            conditionNote: item.conditionNote,
            isCurrent: item.returnedAt === null,
        })),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function listManagedAssets({ actor, filter }: { actor: Actor; filter: ListInput }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot manage assets.");
    const { page, pageSize, offset } = normalizePagination(filter);
    const { items, total } = await listAssets({
        status: filter.status,
        category: filter.category,
        search: filter.search,
        offset,
        limit: pageSize,
    });
    return {
        items: items.map((item) => ({
            id: item.id,
            assetTag: item.assetTag,
            name: item.name,
            category: item.category,
            serialNumber: item.serialNumber,
            status: item.status,
            notes: item.notes,
            currentAssignmentId: item.currentAssignmentId,
            currentEmployeeId: item.currentEmployeeId,
            currentEmployeeName: item.currentEmployeeName,
            createdAt: item.createdAt.toISOString(),
            updatedAt: item.updatedAt.toISOString(),
        })),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function createAsset({ actor, input }: { actor: Actor; input: CreateData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot create assets.");
    const existing = await findAssetByTag(input.assetTag);
    if (existing) throw new ConflictError("That asset tag is already in use.");

    const row = await insertAsset({
        assetTag: input.assetTag,
        name: input.name,
        category: input.category,
        serialNumber: input.serialNumber,
        notes: input.notes,
        status: input.status ?? "AVAILABLE",
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "ASSET_CREATED",
        entityType: "asset",
        entityId: row.id,
        after: { assetTag: row.assetTag, name: row.name, category: row.category, status: row.status },
    });

    return {
        id: row.id,
        assetTag: row.assetTag,
        name: row.name,
        category: row.category,
        serialNumber: row.serialNumber,
        status: row.status,
        notes: row.notes,
        currentEmployeeId: null as string | null,
        currentEmployeeName: null as string | null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}

export async function updateAsset({ actor, input }: { actor: Actor; input: UpdateData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot update assets.");
    const current = await findAssetById(input.assetId);
    if (!current) throw new NotFoundError("Asset not found.");

    if (input.status && current.status === "ASSIGNED") {
        const open = await findOpenAssignmentForAsset(current.id);
        if (open) throw new ConflictError("Return the asset before changing its status.");
    }

    const updated = await updateAssetRow(current.id, {
        name: input.name,
        category: input.category,
        serialNumber: input.serialNumber,
        notes: input.notes,
        status: input.status,
    });
    if (!updated) throw new NotFoundError("Asset not found.");

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "ASSET_UPDATED",
        entityType: "asset",
        entityId: current.id,
        before: { name: current.name, status: current.status, category: current.category },
        after: { name: updated.name, status: updated.status, category: updated.category },
    });

    return {
        id: updated.id,
        assetTag: updated.assetTag,
        name: updated.name,
        category: updated.category,
        serialNumber: updated.serialNumber,
        status: updated.status,
        notes: updated.notes,
        currentEmployeeId: null as string | null,
        currentEmployeeName: null as string | null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
    };
}

export async function assignAsset({ actor, input }: { actor: Actor; input: AssignData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot assign assets.");
    const asset = await findAssetById(input.assetId);
    if (!asset) throw new NotFoundError("Asset not found.");
    if (asset.status === "RETIRED") throw new ConflictError("Retired assets cannot be assigned.");
    if (asset.status === "MAINTENANCE") throw new ConflictError("Assets in maintenance cannot be assigned.");
    if (asset.status === "ASSIGNED") throw new ConflictError("This asset is already assigned.");

    const open = await findOpenAssignmentForAsset(asset.id);
    if (open) throw new ConflictError("This asset already has an open assignment.");

    const employee = await findEmployeeById(input.employeeId);
    if (!employee || employee.status === "EXITED") throw new NotFoundError("Employee not found.");

    const assignment = await db.transaction(async (tx) => {
        const row = await insertAssetAssignment(
            {
                assetId: asset.id,
                employeeId: employee.id,
                assignedByUserId: actor.userId,
                assignedAt: new Date(),
            },
            tx,
        );
        await updateAssetRow(asset.id, { status: "ASSIGNED" }, tx);
        return row;
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "ASSET_ASSIGNED",
        entityType: "asset",
        entityId: asset.id,
        after: { assignmentId: assignment.id, employeeId: employee.id },
    });

    return {
        assignmentId: assignment.id,
        assetId: asset.id,
        employeeId: employee.id,
        assignedAt: assignment.assignedAt.toISOString(),
    };
}

export async function returnAsset({ actor, input }: { actor: Actor; input: ReturnData }) {
    if (!canManage(actor)) throw new ForbiddenError("You cannot return assets.");
    const assignment = await findAssignmentById(input.assignmentId);
    if (!assignment) throw new NotFoundError("Assignment not found.");
    if (assignment.returnedAt) throw new ConflictError("This assignment was already returned.");

    await db.transaction(async (tx) => {
        await returnAssetAssignment(
            assignment.id,
            {
                returnedAt: new Date(),
                returnedByUserId: actor.userId,
                conditionNote: input.conditionNote,
            },
            tx,
        );
        await updateAssetRow(assignment.assetId, { status: "AVAILABLE" }, tx);
    });

    await writeAuditLog({
        actorUserId: actor.userId,
        action: "ASSET_RETURNED",
        entityType: "asset",
        entityId: assignment.assetId,
        after: { assignmentId: assignment.id, employeeId: assignment.employeeId },
    });

    return { assignmentId: assignment.id, assetId: assignment.assetId };
}

export async function getAssetDashboardCounts({ actor }: { actor: Actor }) {
    const assigned =
        actor.employeeId && canViewSelf(actor) ? await countOpenAssignmentsForEmployee(actor.employeeId) : 0;
    return { assigned };
}
