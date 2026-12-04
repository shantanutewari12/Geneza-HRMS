import "server-only";
import { and, asc, count, desc, eq, gte, lte, or, sql, type SQL } from "drizzle-orm";
import {
    announcementReadsTable,
    announcementsTable,
    companyEventsTable,
    departmentsTable,
    designationsTable,
    employeeDocumentsTable,
    employeesTable,
    profileChangeRequestsTable,
    usersTable,
} from "@/drizzle/schemas";
import type { AnnouncementScope } from "@/features/announcements/constants";
import type { CompanyEventScope } from "@/features/calendar/constants";
import type { DocumentCategory } from "@/features/documents/constants";
import type { ProfileChangeStatus } from "@/features/profile-requests/constants";
import { db, type Database, type Transaction } from "@/server/database/client";

type Executor = Database | Transaction;

export type EmployeeDocumentRecord = typeof employeeDocumentsTable.$inferSelect;
export type NewEmployeeDocument = typeof employeeDocumentsTable.$inferInsert;
export type ProfileChangeRequestRecord = typeof profileChangeRequestsTable.$inferSelect;
export type NewProfileChangeRequest = typeof profileChangeRequestsTable.$inferInsert;
export type AnnouncementRecord = typeof announcementsTable.$inferSelect;
export type NewAnnouncement = typeof announcementsTable.$inferInsert;
export type CompanyEventRecord = typeof companyEventsTable.$inferSelect;
export type NewCompanyEvent = typeof companyEventsTable.$inferInsert;

// ---------------------------------------------------------------- ID card / employee photo helpers

export type IdCardEmployeeRow = {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string | null;
    gender: typeof employeesTable.$inferSelect.gender;
    phone: string | null;
    bloodGroup: string | null;
    photoFileKey: string | null;
    photoContentType: string | null;
    departmentName: string | null;
    designationName: string | null;
    departmentId: string | null;
    userId: string | null;
};

export async function findIdCardEmployee(
    employeeId: string,
    executor: Executor = db,
): Promise<IdCardEmployeeRow | null> {
    const [row] = await executor
        .select({
            id: employeesTable.id,
            employeeCode: employeesTable.employeeCode,
            firstName: employeesTable.firstName,
            lastName: employeesTable.lastName,
            gender: employeesTable.gender,
            phone: employeesTable.phone,
            bloodGroup: employeesTable.bloodGroup,
            photoFileKey: employeesTable.photoFileKey,
            photoContentType: employeesTable.photoContentType,
            departmentName: departmentsTable.name,
            designationName: designationsTable.name,
            departmentId: employeesTable.departmentId,
            userId: employeesTable.userId,
        })
        .from(employeesTable)
        .leftJoin(departmentsTable, eq(employeesTable.departmentId, departmentsTable.id))
        .leftJoin(designationsTable, eq(employeesTable.designationId, designationsTable.id))
        .where(eq(employeesTable.id, employeeId));
    return row ?? null;
}

// ---------------------------------------------------------------- documents

export async function insertEmployeeDocument(values: NewEmployeeDocument, executor: Executor = db) {
    const [row] = await executor.insert(employeeDocumentsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the document.");
    return row;
}

export async function findEmployeeDocumentById(
    documentId: string,
    executor: Executor = db,
): Promise<EmployeeDocumentRecord | null> {
    const [row] = await executor.select().from(employeeDocumentsTable).where(eq(employeeDocumentsTable.id, documentId));
    return row ?? null;
}

export async function deleteEmployeeDocument(documentId: string, executor: Executor = db) {
    const [row] = await executor
        .delete(employeeDocumentsTable)
        .where(eq(employeeDocumentsTable.id, documentId))
        .returning();
    return row ?? null;
}

export async function listEmployeeDocuments(
    filter: {
        employeeId: string;
        category?: DocumentCategory;
        offset?: number;
        limit?: number;
    },
    executor: Executor = db,
) {
    const conditions: SQL[] = [eq(employeeDocumentsTable.employeeId, filter.employeeId)];
    if (filter.category) conditions.push(eq(employeeDocumentsTable.category, filter.category));
    const where = and(...conditions);

    const [totalRow] = await executor.select({ value: count() }).from(employeeDocumentsTable).where(where);
    const total = Number(totalRow?.value ?? 0);

    let query = executor
        .select()
        .from(employeeDocumentsTable)
        .where(where)
        .orderBy(desc(employeeDocumentsTable.createdAt))
        .$dynamic();
    if (filter.offset !== undefined) query = query.offset(filter.offset);
    if (filter.limit !== undefined) query = query.limit(filter.limit);
    const items = await query;
    return { items, total };
}

// ---------------------------------------------------------------- profile change requests

export async function insertProfileChangeRequest(values: NewProfileChangeRequest, executor: Executor = db) {
    const [row] = await executor.insert(profileChangeRequestsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the profile change request.");
    return row;
}

export async function findProfileChangeRequestById(
    requestId: string,
    executor: Executor = db,
): Promise<ProfileChangeRequestRecord | null> {
    const [row] = await executor
        .select()
        .from(profileChangeRequestsTable)
        .where(eq(profileChangeRequestsTable.id, requestId));
    return row ?? null;
}

export async function findProfileChangeRequestByIdForUpdate(
    requestId: string,
    executor: Transaction,
): Promise<ProfileChangeRequestRecord | null> {
    const [row] = await executor
        .select()
        .from(profileChangeRequestsTable)
        .where(eq(profileChangeRequestsTable.id, requestId))
        .for("update");
    return row ?? null;
}

export async function updateProfileChangeRequestRow(
    requestId: string,
    values: Partial<Pick<ProfileChangeRequestRecord, "status" | "decisionNote" | "reviewedByUserId" | "reviewedAt">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(profileChangeRequestsTable)
        .set(values)
        .where(eq(profileChangeRequestsTable.id, requestId))
        .returning();
    return row ?? null;
}

export type ProfileChangeListRow = ProfileChangeRequestRecord & {
    employeeFirstName: string;
    employeeLastName: string | null;
    employeeCode: string;
};

export async function listProfileChangeRequests(
    filter: {
        employeeId?: string;
        status?: ProfileChangeStatus;
        offset?: number;
        limit?: number;
    } = {},
    executor: Executor = db,
) {
    const conditions: SQL[] = [];
    if (filter.employeeId) conditions.push(eq(profileChangeRequestsTable.employeeId, filter.employeeId));
    if (filter.status) conditions.push(eq(profileChangeRequestsTable.status, filter.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRow] = await executor.select({ value: count() }).from(profileChangeRequestsTable).where(where);
    const total = Number(totalRow?.value ?? 0);

    let query = executor
        .select({
            request: profileChangeRequestsTable,
            employeeFirstName: employeesTable.firstName,
            employeeLastName: employeesTable.lastName,
            employeeCode: employeesTable.employeeCode,
        })
        .from(profileChangeRequestsTable)
        .innerJoin(employeesTable, eq(profileChangeRequestsTable.employeeId, employeesTable.id))
        .where(where)
        .orderBy(desc(profileChangeRequestsTable.createdAt))
        .$dynamic();
    if (filter.offset !== undefined) query = query.offset(filter.offset);
    if (filter.limit !== undefined) query = query.limit(filter.limit);
    const rows = await query;
    return {
        items: rows.map((row) => ({
            ...row.request,
            employeeFirstName: row.employeeFirstName,
            employeeLastName: row.employeeLastName,
            employeeCode: row.employeeCode,
        })),
        total,
    };
}

// ---------------------------------------------------------------- announcements

export async function insertAnnouncement(values: NewAnnouncement, executor: Executor = db) {
    const [row] = await executor.insert(announcementsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the announcement.");
    return row;
}

export async function findAnnouncementById(
    announcementId: string,
    executor: Executor = db,
): Promise<AnnouncementRecord | null> {
    const [row] = await executor.select().from(announcementsTable).where(eq(announcementsTable.id, announcementId));
    return row ?? null;
}

export async function updateAnnouncementRow(
    announcementId: string,
    values: Partial<Pick<AnnouncementRecord, "title" | "body" | "isActive">>,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(announcementsTable)
        .set(values)
        .where(eq(announcementsTable.id, announcementId))
        .returning();
    return row ?? null;
}

export type AnnouncementListRow = AnnouncementRecord & {
    departmentName: string | null;
    createdByName: string | null;
    isRead: boolean;
};

export async function listVisibleAnnouncements(
    filter: {
        departmentId: string | null;
        includeInactive?: boolean;
        userId: string;
        manageAll?: boolean;
        offset?: number;
        limit?: number;
    },
    executor: Executor = db,
) {
    const visibility: SQL[] = [];
    if (!filter.manageAll) {
        visibility.push(
            or(
                eq(announcementsTable.scope, "COMPANY"),
                filter.departmentId
                    ? and(
                          eq(announcementsTable.scope, "DEPARTMENT"),
                          eq(announcementsTable.departmentId, filter.departmentId),
                      )
                    : sql`false`,
            )!,
        );
    }
    if (!filter.includeInactive || !filter.manageAll) {
        visibility.push(eq(announcementsTable.isActive, true));
    }

    const where = visibility.length > 0 ? and(...visibility) : undefined;
    const [totalRow] = await executor.select({ value: count() }).from(announcementsTable).where(where);
    const total = Number(totalRow?.value ?? 0);

    let query = executor
        .select({
            announcement: announcementsTable,
            departmentName: departmentsTable.name,
            createdByName: usersTable.name,
            readAt: announcementReadsTable.readAt,
        })
        .from(announcementsTable)
        .leftJoin(departmentsTable, eq(announcementsTable.departmentId, departmentsTable.id))
        .leftJoin(usersTable, eq(announcementsTable.createdByUserId, usersTable.id))
        .leftJoin(
            announcementReadsTable,
            and(
                eq(announcementReadsTable.announcementId, announcementsTable.id),
                eq(announcementReadsTable.userId, filter.userId),
            ),
        )
        .where(where)
        .orderBy(desc(announcementsTable.publishedAt))
        .$dynamic();
    if (filter.offset !== undefined) query = query.offset(filter.offset);
    if (filter.limit !== undefined) query = query.limit(filter.limit);
    const rows = await query;
    return {
        items: rows.map((row) => ({
            ...row.announcement,
            departmentName: row.departmentName,
            createdByName: row.createdByName,
            isRead: Boolean(row.readAt),
        })),
        total,
    };
}

export async function markAnnouncementRead(announcementId: string, userId: string, executor: Executor = db) {
    await executor.insert(announcementReadsTable).values({ announcementId, userId }).onConflictDoNothing();
}

export async function countUnreadAnnouncements(
    filter: { userId: string; departmentId: string | null },
    executor: Executor = db,
) {
    const visibility = or(
        eq(announcementsTable.scope, "COMPANY"),
        filter.departmentId
            ? and(eq(announcementsTable.scope, "DEPARTMENT"), eq(announcementsTable.departmentId, filter.departmentId))
            : sql`false`,
    )!;
    const [row] = await executor
        .select({ value: count() })
        .from(announcementsTable)
        .leftJoin(
            announcementReadsTable,
            and(
                eq(announcementReadsTable.announcementId, announcementsTable.id),
                eq(announcementReadsTable.userId, filter.userId),
            ),
        )
        .where(and(eq(announcementsTable.isActive, true), visibility, sql`${announcementReadsTable.readAt} is null`));
    return Number(row?.value ?? 0);
}

// ---------------------------------------------------------------- company events

export async function insertCompanyEvent(values: NewCompanyEvent, executor: Executor = db) {
    const [row] = await executor.insert(companyEventsTable).values(values).returning();
    if (!row) throw new Error("Failed to create the company event.");
    return row;
}

export async function findCompanyEventById(
    eventId: string,
    executor: Executor = db,
): Promise<CompanyEventRecord | null> {
    const [row] = await executor.select().from(companyEventsTable).where(eq(companyEventsTable.id, eventId));
    return row ?? null;
}

export async function updateCompanyEventRow(
    eventId: string,
    values: Partial<
        Pick<CompanyEventRecord, "title" | "description" | "startDate" | "endDate" | "scope" | "departmentId">
    >,
    executor: Executor = db,
) {
    const [row] = await executor
        .update(companyEventsTable)
        .set(values)
        .where(eq(companyEventsTable.id, eventId))
        .returning();
    return row ?? null;
}

export async function deleteCompanyEvent(eventId: string, executor: Executor = db) {
    const [row] = await executor.delete(companyEventsTable).where(eq(companyEventsTable.id, eventId)).returning();
    return row ?? null;
}

export type CompanyEventListRow = CompanyEventRecord & {
    departmentName: string | null;
};

export async function listVisibleCompanyEventsInRange(
    filter: {
        from: string;
        to: string;
        departmentId: string | null;
    },
    executor: Executor = db,
): Promise<CompanyEventListRow[]> {
    const visibility = or(
        eq(companyEventsTable.scope, "COMPANY" satisfies CompanyEventScope),
        filter.departmentId
            ? and(
                  eq(companyEventsTable.scope, "DEPARTMENT" satisfies CompanyEventScope),
                  eq(companyEventsTable.departmentId, filter.departmentId),
              )
            : sql`false`,
    )!;
    const rows = await executor
        .select({
            event: companyEventsTable,
            departmentName: departmentsTable.name,
        })
        .from(companyEventsTable)
        .leftJoin(departmentsTable, eq(companyEventsTable.departmentId, departmentsTable.id))
        .where(
            and(visibility, lte(companyEventsTable.startDate, filter.to), gte(companyEventsTable.endDate, filter.from)),
        )
        .orderBy(asc(companyEventsTable.startDate), asc(companyEventsTable.title));
    return rows.map((row) => ({ ...row.event, departmentName: row.departmentName }));
}

export type { AnnouncementScope };
