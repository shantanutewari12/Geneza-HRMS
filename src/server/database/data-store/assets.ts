import "server-only";
import { and, count, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { assetAssignmentsTable, assetsTable, employeesTable } from "@/drizzle/schemas";
import type { AssetCategory, AssetStatus } from "@/features/assets/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type AssetRecord = typeof assetsTable.$inferSelect;
export type NewAsset = typeof assetsTable.$inferInsert;
export type AssetAssignmentRecord = typeof assetAssignmentsTable.$inferSelect;
export type NewAssetAssignment = typeof assetAssignmentsTable.$inferInsert;

export type AssetListRow = AssetRecord & {
    currentEmployeeId: string | null;
    currentEmployeeName: string | null;
};

export type MyAssetAssignmentRow = {
    assignmentId: string;
    assetId: string;
    assetTag: string;
    name: string;
    category: AssetCategory;
    serialNumber: string | null;
    status: AssetStatus;
    assignedAt: Date;
    returnedAt: Date | null;
    conditionNote: string | null;
};

export async function insertAsset(values: NewAsset, executor: Executor = db) {
    const [row] = await executor.insert(assetsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the asset.");
    return row;
}

export async function findAssetById(assetId: string, executor: Executor = db) {
    const [row] = await executor.select().from(assetsTable).where(eq(assetsTable.id, assetId));
    return row ?? null;
}

export async function findAssetByTag(assetTag: string, executor: Executor = db) {
    const [row] = await executor.select().from(assetsTable).where(eq(assetsTable.assetTag, assetTag));
    return row ?? null;
}

export async function updateAssetRow(
    assetId: string,
    values: Partial<Pick<AssetRecord, "name" | "category" | "serialNumber" | "status" | "notes">>,
    executor: Executor = db,
) {
    const [row] = await executor.update(assetsTable).set(values).where(eq(assetsTable.id, assetId)).returning();
    return row ?? null;
}

function assetWhere(filter: { status?: AssetStatus; category?: AssetCategory; search?: string }): SQL | undefined {
    const search = filter.search?.trim();
    return and(
        filter.status ? eq(assetsTable.status, filter.status) : undefined,
        filter.category ? eq(assetsTable.category, filter.category) : undefined,
        search
            ? or(
                  ilike(assetsTable.assetTag, `%${search}%`),
                  ilike(assetsTable.name, `%${search}%`),
                  ilike(assetsTable.serialNumber, `%${search}%`),
              )
            : undefined,
    );
}

export async function listAssets(
    filter: { status?: AssetStatus; category?: AssetCategory; search?: string; offset: number; limit: number },
    executor: Executor = db,
) {
    const where = assetWhere(filter);
    const [items, [{ total } = { total: 0 }]] = await Promise.all([
        executor
            .select({
                id: assetsTable.id,
                assetTag: assetsTable.assetTag,
                name: assetsTable.name,
                category: assetsTable.category,
                serialNumber: assetsTable.serialNumber,
                status: assetsTable.status,
                notes: assetsTable.notes,
                createdAt: assetsTable.createdAt,
                updatedAt: assetsTable.updatedAt,
                currentAssignmentId: assetAssignmentsTable.id,
                currentEmployeeId: employeesTable.id,
                currentEmployeeName: employeesTable.firstName,
            })
            .from(assetsTable)
            .leftJoin(
                assetAssignmentsTable,
                and(eq(assetAssignmentsTable.assetId, assetsTable.id), isNull(assetAssignmentsTable.returnedAt)),
            )
            .leftJoin(employeesTable, eq(assetAssignmentsTable.employeeId, employeesTable.id))
            .where(where)
            .orderBy(desc(assetsTable.updatedAt))
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ total: count() }).from(assetsTable).where(where),
    ]);
    return { items, total };
}

export async function insertAssetAssignment(values: NewAssetAssignment, executor: Executor = db) {
    const [row] = await executor.insert(assetAssignmentsTable).values(values).returning();
    if (!row) throw new Error("Failed to assign the asset.");
    return row;
}

export async function findOpenAssignmentForAsset(assetId: string, executor: Executor = db) {
    const [row] = await executor
        .select()
        .from(assetAssignmentsTable)
        .where(and(eq(assetAssignmentsTable.assetId, assetId), isNull(assetAssignmentsTable.returnedAt)));
    return row ?? null;
}

export async function findAssignmentById(assignmentId: string, executor: Executor = db) {
    const [row] = await executor.select().from(assetAssignmentsTable).where(eq(assetAssignmentsTable.id, assignmentId));
    return row ?? null;
}

export async function returnAssetAssignment(
    assignmentId: string,
    values: { returnedAt: Date; returnedByUserId: string; conditionNote: string | null },
    executor: Executor = db,
) {
    const [row] = await executor
        .update(assetAssignmentsTable)
        .set(values)
        .where(eq(assetAssignmentsTable.id, assignmentId))
        .returning();
    return row ?? null;
}

export async function listAssignmentsForEmployee(
    filter: { employeeId: string; currentOnly?: boolean; offset: number; limit: number },
    executor: Executor = db,
) {
    const where = and(
        eq(assetAssignmentsTable.employeeId, filter.employeeId),
        filter.currentOnly ? isNull(assetAssignmentsTable.returnedAt) : undefined,
    );
    const [items, [{ total } = { total: 0 }]] = await Promise.all([
        executor
            .select({
                assignmentId: assetAssignmentsTable.id,
                assetId: assetsTable.id,
                assetTag: assetsTable.assetTag,
                name: assetsTable.name,
                category: assetsTable.category,
                serialNumber: assetsTable.serialNumber,
                status: assetsTable.status,
                assignedAt: assetAssignmentsTable.assignedAt,
                returnedAt: assetAssignmentsTable.returnedAt,
                conditionNote: assetAssignmentsTable.conditionNote,
            })
            .from(assetAssignmentsTable)
            .innerJoin(assetsTable, eq(assetAssignmentsTable.assetId, assetsTable.id))
            .where(where)
            .orderBy(desc(assetAssignmentsTable.assignedAt))
            .offset(filter.offset)
            .limit(filter.limit),
        executor.select({ total: count() }).from(assetAssignmentsTable).where(where),
    ]);
    return { items, total };
}

export async function countOpenAssignmentsForEmployee(employeeId: string, executor: Executor = db) {
    const [{ total } = { total: 0 }] = await executor
        .select({ total: count() })
        .from(assetAssignmentsTable)
        .where(and(eq(assetAssignmentsTable.employeeId, employeeId), isNull(assetAssignmentsTable.returnedAt)));
    return total;
}
