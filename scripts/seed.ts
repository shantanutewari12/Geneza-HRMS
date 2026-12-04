/**
 * Development seed: a small company with one person per role, so access control and the org chart can be
 * exercised locally. Refuses to run in production. Passwords come from SEED_PASSWORD, or a random one is generated
 * and printed once. Never commit real credentials; these accounts exist only in your local database.
 *
 * Run: pnpm db:seed            (adds whatever is missing; safe to repeat)
 *      pnpm db:seed -- --reset (first removes every @geneza.test account and the org data, then re-creates it)
 *      pnpm db:seed -- --reset-attendance (re-creates only the sample punches and correction requests)
 *      pnpm db:seed -- --reset-leave (re-creates only the sample leave requests)
 *      pnpm db:seed -- --reset-timesheet (re-creates only the sample timesheets)
 *      pnpm db:seed -- --reset-payroll (re-creates only the sample payroll periods and payslips)
 *      pnpm db:seed -- --reset-self-service (re-creates sample announcements and company events)
 *      pnpm db:seed -- --reset-phase10 (or --reset-helpdesk / --reset-assets / --reset-performance)
 *      pnpm db:seed -- --reset-ai (re-creates sample indexed HR policy documents for Ask AI)
 */
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import {
    aiConversationsTable,
    aiMessagesTable,
    aiPolicyChunksTable,
    aiPolicyDocumentsTable,
    announcementsTable,
    assetAssignmentsTable,
    assetsTable,
    companyEventsTable,
    departmentsTable,
    designationsTable,
    employeesTable,
    goalsTable,
    helpdeskCommentsTable,
    helpdeskTicketsTable,
    offboardingCasesTable,
    offboardingTasksTable,
    performanceCyclesTable,
    performanceReviewsTable,
} from "@/drizzle/schemas";
import { serverEnv } from "@/data/env/server";
import type { UserRole } from "@/features/auth/constants";
import { addDays, istDateKey, istInstant, istWeekday } from "@/features/attendance/utils/ist";
import { createEmployeeSchema } from "@/features/employees/schemas";
import { SAMPLE_LEAVE_TYPES } from "@/features/leave/constants";
import { createLeaveTypeSchema } from "@/features/leave/schemas";
import { buildPayrollPeriodLabel } from "@/features/payroll/utils/payroll-format";
import { SAMPLE_TIMESHEET_GROUPS } from "@/features/timesheets/constants";
import { buildPeriodLabel } from "@/features/timesheets/utils/period-label";
import { updateDepartmentSchema } from "@/features/organization/schemas";
import { db } from "@/server/database/client";
import {
    findHolidayByDate,
    insertCorrection,
    insertPunch,
    listPunchesForEmployees,
} from "@/server/database/data-store/attendance";
import { findEmployeeById, findEmployeeByWorkEmail, updateEmployeeRow } from "@/server/database/data-store/employees";
import {
    findLeaveTypeByCode,
    insertLeaveRequest,
    insertLeaveType,
    listLeaveRequestRows,
} from "@/server/database/data-store/leave";
import { listOnboardingTasks } from "@/server/database/data-store/onboarding";
import {
    findDepartmentById,
    findDesignationById,
    listDepartments,
    listDesignations,
} from "@/server/database/data-store/organization";
import {
    findPayrollPeriodByYearMonth,
    findPayslipByEmployeePeriod,
    insertPayrollPeriod,
    insertPayslip,
    updatePayrollPeriodRow,
} from "@/server/database/data-store/payroll";
import { insertAnnouncement, insertCompanyEvent } from "@/server/database/data-store/self-service";
import { buildPayslipFileName, generatePayslipPdf } from "@/server/services/payslip-pdf";
import {
    findPeriodByDates,
    findTimesheetByEmployeePeriod,
    insertGroup,
    insertPeriod,
    insertTimesheet,
    insertTimesheetEntry,
    listGroupRows,
    recalcTimesheetTotalMinutes,
} from "@/server/database/data-store/timesheets";
import { findUserByEmail } from "@/server/database/data-store/users";
import { completeOnboardingTask, createEmployee } from "@/server/services/employee-admin";
import { createHoliday } from "@/server/services/attendance";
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

// Fixed-date public holidays, so the calendar and the attendance rules have something to show.
const HOLIDAYS = [
    { month: "01-26", name: "Republic Day" },
    { month: "05-01", name: "May Day" },
    { month: "08-15", name: "Independence Day" },
    { month: "10-02", name: "Gandhi Jayanti" },
    { month: "12-25", name: "Christmas" },
];
const thisYear = Number(istDateKey(new Date()).slice(0, 4));
for (const year of [thisYear, thisYear + 1]) {
    for (const holiday of HOLIDAYS) {
        const date = `${year}-${holiday.month}`;
        if (!(await findHolidayByDate(date)))
            await createHoliday({ actorUserId: null, input: { date, name: holiday.name } });
    }
}

// Two months of believable attendance for anyone who has none yet, with the usual mix of late days, half days,
// absences and one forgotten clock out, so the calendar, the team views and corrections have data to show.
// `--reset-attendance` wipes the punches and correction requests of the development accounts and seeds them afresh.
const todayKey = istDateKey(new Date());
if (process.argv.includes("--reset-attendance")) {
    await db.execute(sql`
        delete from attendance_punches
        where employee_id in (select id from employees where work_email like '%@geneza.test')
    `);
    await db.execute(sql`
        delete from attendance_corrections
        where employee_id in (select id from employees where work_email like '%@geneza.test')
    `);
    console.warn("Removed existing development attendance data.");
}
const dayHash = (value: string) => [...value].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);
let seededDays = 0;
for (const person of PEOPLE) {
    const employeeId = employeeIds.get(person.key);
    if (!employeeId) continue;
    const from = addDays(todayKey, -60);
    if ((await listPunchesForEmployees([employeeId], from, todayKey)).length > 0) continue;

    let missingOutDay: string | null = null;
    for (let date = from; date < todayKey; date = addDays(date, 1)) {
        const weekday = istWeekday(date);
        if (weekday === 0 || weekday === 6 || (await findHolidayByDate(date)) || date < person.joined) continue;

        const roll = dayHash(`${person.key}:${date}`) % 12;
        const minute = dayHash(`${date}:${person.key}`) % 25;
        const pad = (value: number) => String(value).padStart(2, "0");
        let clockIn = `09:${pad(10 + (minute % 15))}`;
        let clockOut: string | null = `18:${pad(30 + (minute % 25))}`;
        if (roll === 0) continue; // absent
        if (roll === 1) clockOut = "13:30"; // half day
        if (roll === 2 || roll === 3) clockIn = `10:${pad(5 + minute)}`; // late
        // Keep the forgotten clock out recent enough to still be inside the 30 day correction window.
        if (roll === 4 && missingOutDay === null && date >= addDays(todayKey, -20)) {
            clockOut = null; // forgot to clock out
            missingOutDay = date;
        }

        // Everyone punches from the Chennai office; one day in twelve the browser refused to share a location.
        const shared = {
            locationStatus: "SHARED" as const,
            locationCity: "Chennai",
            locationState: "Tamil Nadu",
            locationCountry: "India",
            locationAccuracyM: 12 + (minute % 30),
        };
        const noLocation = roll === 5;
        const base = { employeeId, workDate: date, source: "WEB" as const };
        await insertPunch({
            ...base,
            ...(noLocation
                ? { locationStatus: "DENIED" as const, needsReview: true, reviewReason: "NO_LOCATION" as const }
                : shared),
            kind: "IN",
            punchedAt: istInstant(date, clockIn),
            idempotencyKey: `seed:${person.key}:${date}:in`,
        });
        if (clockOut) {
            await insertPunch({
                ...base,
                ...shared,
                kind: "OUT",
                punchedAt: istInstant(date, clockOut),
                idempotencyKey: `seed:${person.key}:${date}:out`,
            });
        }
        seededDays += 1;
    }

    // Leave one open correction request for the demo, so HR has something in the queue.
    const user = await findUserByEmail(person.email);
    if (missingOutDay && person.key === "shantanu" && user) {
        await insertCorrection({
            employeeId,
            workDate: missingOutDay,
            clockIn: istInstant(missingOutDay, "09:20"),
            clockOut: istInstant(missingOutDay, "18:35"),
            reason: "Forgot to clock out before leaving.",
            requestedByUserId: user.id,
        });
    }
}
if (seededDays > 0) console.warn(`Seeded ${seededDays} days of sample attendance.`);
// Leave types HR would normally configure in the app, plus a few requests so the balances, approval queue,
// calendar and dashboard have something to show. `--reset-leave` removes the development accounts' requests first.
for (const sample of SAMPLE_LEAVE_TYPES) {
    if (await findLeaveTypeByCode(sample.code)) continue;
    await insertLeaveType(createLeaveTypeSchema.parse(sample));
}
if (process.argv.includes("--reset-leave")) {
    await db.execute(sql`
        delete from leave_requests
        where employee_id in (select id from employees where work_email like '%@geneza.test')
    `);
    console.warn("Removed existing development leave requests.");
}
const weekdayOnOrAfter = (date: string) => {
    let day = date;
    while (istWeekday(day) === 0 || istWeekday(day) === 6) day = addDays(day, 1);
    return day;
};
const shantanuId = employeeIds.get("shantanu");
const joshuaId = employeeIds.get("joshua");
const paulUser = await findUserByEmail("paul@geneza.test");
const shantanuUser = await findUserByEmail("shantanu@geneza.test");
const joshuaUser = await findUserByEmail("joshua@geneza.test");
if (
    shantanuId &&
    joshuaId &&
    paulUser &&
    shantanuUser &&
    joshuaUser &&
    (await listLeaveRequestRows({ offset: 0, limit: 1, employeeId: shantanuId })).total === 0
) {
    const typeId = async (code: string) => (await findLeaveTypeByCode(code))?.id;
    const casual = await typeId("CL");
    const sick = await typeId("SL");
    const earned = await typeId("EL");
    if (casual && sick && earned) {
        const pastDay = weekdayOnOrAfter(addDays(todayKey, -21));
        const rejectedDay = weekdayOnOrAfter(addDays(todayKey, -9));
        const pendingStart = weekdayOnOrAfter(addDays(todayKey, 9));
        const soonDay = weekdayOnOrAfter(addDays(todayKey, 3));
        const decided = { decidedByUserId: paulUser.id, decidedAt: new Date() };

        // Someone who is on leave did not punch in: clear the sample punches for that day.
        await db.execute(sql`
            delete from attendance_punches where employee_id = ${shantanuId} and work_date = ${pastDay}
        `);
        await insertLeaveRequest({
            employeeId: shantanuId,
            leaveTypeId: casual,
            startDate: pastDay,
            endDate: pastDay,
            dayPart: "FULL",
            days: 1,
            reason: "Family function.",
            status: "APPROVED",
            requestedByUserId: shantanuUser.id,
            decisionNote: "Enjoy.",
            ...decided,
        });
        await insertLeaveRequest({
            employeeId: shantanuId,
            leaveTypeId: sick,
            startDate: rejectedDay,
            endDate: rejectedDay,
            dayPart: "FULL",
            days: 1,
            reason: "Not feeling well.",
            status: "REJECTED",
            requestedByUserId: shantanuUser.id,
            decisionNote: "Release day: please take it after the deployment.",
            ...decided,
        });
        await insertLeaveRequest({
            employeeId: shantanuId,
            leaveTypeId: earned,
            startDate: pendingStart,
            endDate: weekdayOnOrAfter(addDays(pendingStart, 1)),
            dayPart: "FULL",
            days: 2,
            reason: "Short trip home.",
            status: "PENDING",
            requestedByUserId: shantanuUser.id,
        });
        await insertLeaveRequest({
            employeeId: joshuaId,
            leaveTypeId: casual,
            startDate: soonDay,
            endDate: soonDay,
            dayPart: "FIRST_HALF",
            days: 0.5,
            reason: "Doctor's appointment.",
            status: "APPROVED",
            requestedByUserId: joshuaUser.id,
            ...decided,
        });
        console.warn("Seeded sample leave requests.");
    }
}

// Open periods (5-day + 7-day), groups, and a few sample sheets so the timesheet UI has data.
if (process.argv.includes("--reset-timesheet")) {
    await db.execute(sql`
        delete from timesheets
        where employee_id in (select id from employees where work_email like '%@geneza.test')
    `);
    await db.execute(sql`delete from timesheet_periods`);
    await db.execute(sql`delete from timesheet_groups`);
    console.warn("Removed existing development timesheet periods, groups and sheets.");
}

const weekday = istWeekday(todayKey); // 0 Sun … 6 Sat
const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
const weekStart = addDays(todayKey, mondayOffset);
const period7Start = weekStart;
const period7End = addDays(weekStart, 6);
const period5Start = addDays(weekStart, -7);
const period5End = addDays(weekStart, -3);

async function ensurePeriod(startDate: string, endDate: string) {
    const existing = await findPeriodByDates(startDate, endDate);
    if (existing) return existing;
    return insertPeriod({
        label: buildPeriodLabel(startDate),
        startDate,
        endDate,
        status: "OPEN",
    });
}

const period7 = await ensurePeriod(period7Start, period7End);
const period5 = await ensurePeriod(period5Start, period5End);

const existingGroups = await listGroupRows();
if (existingGroups.length === 0) {
    for (const sample of SAMPLE_TIMESHEET_GROUPS) {
        await insertGroup({ name: sample.name, isActive: sample.isActive });
    }
}
const groups = await listGroupRows({ activeOnly: true });
const platformGroup = groups.find((group: { name: string }) => group.name === "Platform") ?? groups[0];
const clientGroup =
    groups.find((group: { name: string }) => group.name === "Client delivery") ?? groups[1] ?? platformGroup;
if (!platformGroup) throw new Error("Seed expects at least one timesheet project.");

if (
    shantanuId &&
    joshuaId &&
    !(await findTimesheetByEmployeePeriod(shantanuId, period7.id)) &&
    !(await findTimesheetByEmployeePeriod(shantanuId, period5.id))
) {
    const draft = await insertTimesheet({
        employeeId: shantanuId,
        periodId: period7.id,
        status: "DRAFT",
        totalMinutes: 0,
    });
    await insertTimesheetEntry({
        timesheetId: draft.id,
        actualDate: period7Start,
        groupId: platformGroup.id,
        invoicable: false,
        itemVal: null,
        fromTime: "09:00",
        toTime: "17:36",
        workMinutes: 516,
        remarks: "Timesheet module rewrite.",
    });
    await insertTimesheetEntry({
        timesheetId: draft.id,
        actualDate: addDays(period7Start, 1),
        groupId: clientGroup!.id,
        invoicable: true,
        itemVal: "INV-1001",
        fromTime: "10:00",
        toTime: "18:00",
        workMinutes: 480,
        remarks: "Client delivery.",
    });
    await recalcTimesheetTotalMinutes(draft.id);

    const submitted = await insertTimesheet({
        employeeId: shantanuId,
        periodId: period5.id,
        status: "SUBMITTED",
        submittedAt: new Date(),
        totalMinutes: 0,
    });
    await insertTimesheetEntry({
        timesheetId: submitted.id,
        actualDate: period5Start,
        groupId: platformGroup.id,
        invoicable: false,
        itemVal: null,
        fromTime: "09:00",
        toTime: "17:00",
        workMinutes: 480,
        remarks: "Previous period work.",
    });
    await recalcTimesheetTotalMinutes(submitted.id);

    const rejected = await insertTimesheet({
        employeeId: joshuaId,
        periodId: period7.id,
        status: "REJECTED",
        submittedAt: new Date(),
        totalMinutes: 0,
    });
    await insertTimesheetEntry({
        timesheetId: rejected.id,
        actualDate: period7Start,
        groupId: platformGroup.id,
        invoicable: false,
        itemVal: null,
        fromTime: "09:00",
        toTime: "13:00",
        workMinutes: 240,
        remarks: "Needs clearer remarks.",
    });
    await recalcTimesheetTotalMinutes(rejected.id);
    console.warn("Seeded sample timesheet periods, projects and entries.");
}

// One closed period with a published payslip for shantanu, plus one open period for uploads.
if (process.argv.includes("--reset-payroll")) {
    await db.execute(sql`
        delete from payslips
        where employee_id in (select id from employees where work_email like '%@geneza.test')
    `);
    await db.execute(sql`delete from payroll_periods`);
    console.warn("Removed existing development payroll periods and payslips.");
}

const anandUser = await findUserByEmail("anand.mani@geneza.test");
const closedYear = 2026;
const closedMonth = 10;
const openYear = 2026;
const openMonth = 11;

async function ensurePayrollPeriod(year: number, month: number, status: "OPEN" | "CLOSED") {
    const existing = await findPayrollPeriodByYearMonth(year, month);
    if (existing) return existing;
    return insertPayrollPeriod({
        year,
        month,
        label: buildPayrollPeriodLabel(year, month),
        status,
    });
}

let closedPayrollPeriod = await ensurePayrollPeriod(closedYear, closedMonth, "CLOSED");
if (closedPayrollPeriod.status !== "CLOSED") {
    closedPayrollPeriod = (await updatePayrollPeriodRow(closedPayrollPeriod.id, { status: "CLOSED" }))!;
}
const openPayrollPeriod = await ensurePayrollPeriod(openYear, openMonth, "OPEN");

if (shantanuId && anandUser && !(await findPayslipByEmployeePeriod(shantanuId, closedPayrollPeriod.id))) {
    const employee = await findEmployeeById(shantanuId);
    if (!employee) throw new Error("Expected seeded shantanu employee.");
    const department = employee.departmentId ? await findDepartmentById(employee.departmentId) : null;
    const designation = employee.designationId ? await findDesignationById(employee.designationId) : null;
    const sampleAmounts = {
        currency: "INR",
        gross: 120000,
        net: 95000,
        basic: 60000,
        hra: 24000,
        allowances: 16000,
        deductions: 25000,
        bonus: 10000,
        exGratia: 0,
        notes: "Sample published payslip for development.",
    };
    const samplePdf = await generatePayslipPdf({
        employee: {
            employeeCode: employee.employeeCode,
            fullName: [employee.firstName, employee.lastName].filter(Boolean).join(" "),
            departmentName: department?.name ?? null,
            designationName: designation?.name ?? null,
            city: employee.city,
            workLocation: employee.workLocation,
        },
        period: {
            year: closedPayrollPeriod.year,
            month: closedPayrollPeriod.month,
            label: closedPayrollPeriod.label,
        },
        amounts: sampleAmounts,
    });
    const fileName = buildPayslipFileName(employee.employeeCode, closedPayrollPeriod.year, closedPayrollPeriod.month);
    const fileKey = `payslips/${shantanuId}/${closedPayrollPeriod.id}/${randomUUID()}.pdf`;
    const absolute = path.resolve(serverEnv.STORAGE_DIR, fileKey);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, samplePdf);

    await insertPayslip({
        employeeId: shantanuId,
        periodId: closedPayrollPeriod.id,
        status: "PUBLISHED",
        currency: sampleAmounts.currency,
        gross: sampleAmounts.gross,
        net: sampleAmounts.net,
        basic: sampleAmounts.basic,
        hra: sampleAmounts.hra,
        allowances: sampleAmounts.allowances,
        deductions: sampleAmounts.deductions,
        bonus: sampleAmounts.bonus,
        exGratia: sampleAmounts.exGratia,
        notes: sampleAmounts.notes,
        fileKey,
        fileName,
        fileSize: samplePdf.byteLength,
        contentType: "application/pdf",
        uploadedByUserId: anandUser.id,
        publishedAt: new Date(),
        publishedByUserId: anandUser.id,
    });
    console.warn(
        `Seeded payroll periods (${closedPayrollPeriod.label} closed + ${openPayrollPeriod.label} open) and a published payslip for shantanu.`,
    );
}

// Phase 8 self-service samples: ID-card fields, announcement, company event.
if (process.argv.includes("--reset-self-service")) {
    await db.delete(announcementsTable);
    await db.delete(companyEventsTable);
    console.warn("Removed existing development announcements and company events.");
}

if (shantanuId) {
    const employee = await findEmployeeById(shantanuId);
    if (employee && !employee.bloodGroup) {
        await updateEmployeeRow(shantanuId, {
            bloodGroup: "O-ve",
            phone: employee.phone ?? "9368042721",
            gender: employee.gender ?? "MALE",
        });
        console.warn("Seeded blood group / contact fields for shantanu ID card.");
    }
}

const saurabhUser = await findUserByEmail("saurabh.gupta@geneza.test");
const engDepartmentId = departmentIds.get("ENG");
const existingAnnouncements = await db.select({ id: announcementsTable.id }).from(announcementsTable).limit(1);
if (saurabhUser && existingAnnouncements.length === 0) {
    await insertAnnouncement({
        title: "Welcome to Geneza HRMS self-service",
        body: "Use Digital ID, Documents, Announcements, and Calendar from the sidebar. Profile changes go through HR review.",
        scope: "COMPANY",
        departmentId: null,
        createdByUserId: saurabhUser.id,
        isActive: true,
        publishedAt: new Date(),
    });
    if (engDepartmentId) {
        await insertAnnouncement({
            title: "Engineering stand-up reminder",
            body: "Engineering team: daily stand-up remains at 10:00 IST.",
            scope: "DEPARTMENT",
            departmentId: engDepartmentId,
            createdByUserId: saurabhUser.id,
            isActive: true,
            publishedAt: new Date(),
        });
    }
    console.warn("Seeded sample announcements.");
}

const existingEvents = await db.select({ id: companyEventsTable.id }).from(companyEventsTable).limit(1);
if (saurabhUser && existingEvents.length === 0) {
    const monthPrefix = todayKey.slice(0, 7);
    const day = Math.min(Number(todayKey.slice(8, 10)) + 5, 28);
    const safeStart = `${monthPrefix}-${String(day).padStart(2, "0")}`;
    await insertCompanyEvent({
        title: "Town hall",
        description: "Company-wide quarterly town hall.",
        startDate: safeStart,
        endDate: safeStart,
        scope: "COMPANY",
        departmentId: null,
        createdByUserId: saurabhUser.id,
    });
    console.warn("Seeded sample company event.");
}

// Phase 10: helpdesk, assets, performance samples.
const resetPhase10 =
    process.argv.includes("--reset-phase10") ||
    process.argv.includes("--reset-helpdesk") ||
    process.argv.includes("--reset-assets") ||
    process.argv.includes("--reset-performance");

if (resetPhase10 || process.argv.includes("--reset-helpdesk")) {
    await db.delete(helpdeskCommentsTable);
    await db.delete(helpdeskTicketsTable);
    console.warn("Removed existing development helpdesk tickets.");
}
if (resetPhase10 || process.argv.includes("--reset-assets")) {
    await db.delete(assetAssignmentsTable);
    await db.delete(assetsTable);
    console.warn("Removed existing development assets.");
}
if (resetPhase10 || process.argv.includes("--reset-performance")) {
    await db.delete(performanceReviewsTable);
    await db.delete(goalsTable);
    await db.delete(performanceCyclesTable);
    console.warn("Removed existing development performance data.");
}
if (process.argv.includes("--reset-phase10")) {
    await db.delete(offboardingTasksTable);
    await db.delete(offboardingCasesTable);
    console.warn("Removed existing development offboarding cases.");
}

const existingTickets = await db.select({ id: helpdeskTicketsTable.id }).from(helpdeskTicketsTable).limit(1);
if (shantanuId && saurabhUser && existingTickets.length === 0) {
    const shantanuUser = await findUserByEmail("shantanu@geneza.test");
    if (shantanuUser) {
        await db.insert(helpdeskTicketsTable).values({
            requesterEmployeeId: shantanuId,
            category: "IT",
            title: "Laptop dock not connecting",
            description: "USB-C dock loses display after sleep. Please advise.",
            priority: "MEDIUM",
            status: "OPEN",
            createdByUserId: shantanuUser.id,
        });
        console.warn("Seeded sample helpdesk ticket for shantanu.");
    }
}

const existingAssets = await db.select({ id: assetsTable.id }).from(assetsTable).limit(1);
if (shantanuId && saurabhUser && existingAssets.length === 0) {
    const [laptop] = await db
        .insert(assetsTable)
        .values({
            assetTag: "GZ-LTP-001",
            name: "MacBook Pro 14",
            category: "LAPTOP",
            serialNumber: "C02SEED001",
            status: "ASSIGNED",
            notes: "Seed laptop",
        })
        .returning();
    await db.insert(assetsTable).values({
        assetTag: "GZ-MON-001",
        name: "Dell UltraSharp 27",
        category: "MONITOR",
        status: "AVAILABLE",
    });
    if (laptop) {
        await db.insert(assetAssignmentsTable).values({
            assetId: laptop.id,
            employeeId: shantanuId,
            assignedByUserId: saurabhUser.id,
            assignedAt: new Date(),
        });
    }
    console.warn("Seeded sample assets (assigned laptop + available monitor).");
}

const existingCycles = await db.select({ id: performanceCyclesTable.id }).from(performanceCyclesTable).limit(1);
if (shantanuId && saurabhUser && existingCycles.length === 0) {
    const year = Number(todayKey.slice(0, 4));
    const quarter = Math.ceil(Number(todayKey.slice(5, 7)) / 3) as 1 | 2 | 3 | 4;
    const [cycle] = await db
        .insert(performanceCyclesTable)
        .values({
            label: `${year} Q${quarter}`,
            year,
            quarter,
            status: "OPEN",
        })
        .returning();
    const shantanuUser = await findUserByEmail("shantanu@geneza.test");
    if (cycle && shantanuUser) {
        await db.insert(goalsTable).values({
            employeeId: shantanuId,
            cycleId: cycle.id,
            title: "Ship Phase 10 modules",
            description: "Helpdesk, assets, performance, and offboarding.",
            progress: 40,
            status: "IN_PROGRESS",
            createdByUserId: shantanuUser.id,
        });
        await db.insert(performanceReviewsTable).values({
            employeeId: shantanuId,
            cycleId: cycle.id,
            selfReview: "Making steady progress on workplace modules.",
            status: "DRAFT",
        });
    }
    console.warn("Seeded sample performance cycle, goal, and draft review.");
}

// Phase 11: sample HR policy corpus for Ask AI (mock embeddings; works without HF_API_TOKEN).
const resetAi = process.argv.includes("--reset-ai");
if (resetAi) {
    await db.delete(aiMessagesTable);
    await db.delete(aiConversationsTable);
    await db.delete(aiPolicyChunksTable);
    await db.delete(aiPolicyDocumentsTable);
    console.warn("Removed existing development AI policy documents and conversations.");
}

const existingAiDocs = await db.select({ id: aiPolicyDocumentsTable.id }).from(aiPolicyDocumentsTable).limit(1);
if (saurabhUser && existingAiDocs.length === 0) {
    const { chunkPolicyText } = await import("@/server/ai/chunk");
    const { mockEmbedText } = await import("@/server/ai/providers/mock");
    const storageRoot = serverEnv.STORAGE_DIR;

    const policies: { title: string; description: string; body: string }[] = [
        {
            title: "Leave policy (snippet)",
            description: "Seeded casual / sick leave entitlements for Ask AI demos.",
            body: [
                "LEAVE POLICY",
                "",
                "Casual leave",
                "Employees are entitled to 12 days of casual leave per calendar year.",
                "Casual leave may be taken in half-day increments with manager approval.",
                "",
                "Sick leave",
                "Employees are entitled to 10 days of sick leave per calendar year.",
                "Sick leave of more than two consecutive days may require a medical certificate.",
                "",
                "Carry forward",
                "Unused casual leave does not carry forward. Unused sick leave may carry forward up to 5 days.",
            ].join("\n"),
        },
        {
            title: "Holiday policy (snippet)",
            description: "Seeded public holiday rules for Ask AI demos.",
            body: [
                "HOLIDAY POLICY",
                "",
                "Public holidays",
                "Geneza observes national and regional public holidays published on the company calendar.",
                "Employees are not required to work on declared public holidays unless scheduled for essential coverage.",
                "",
                "Floating holidays",
                "Each employee may take 2 floating holidays per year for cultural or personal observances.",
                "Floating holidays must be requested at least 7 days in advance and approved by the manager.",
                "",
                "Working on a holiday",
                "If an employee is required to work on a public holiday, compensatory off should be granted within 30 days.",
            ].join("\n"),
        },
    ];

    for (const policy of policies) {
        const documentId = randomUUID();
        const fileName = `${policy.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
        const fileKey = `ai-policies/${documentId}/${randomUUID()}.txt`;
        const absolute = path.resolve(storageRoot, ...fileKey.split("/"));
        await mkdir(path.dirname(absolute), { recursive: true });
        await writeFile(absolute, policy.body, "utf8");

        await db.insert(aiPolicyDocumentsTable).values({
            id: documentId,
            title: policy.title,
            description: policy.description,
            fileKey,
            fileName,
            fileSize: Buffer.byteLength(policy.body, "utf8"),
            contentType: "text/plain",
            status: "INDEXED",
            chunkCount: 0,
            uploadedByUserId: saurabhUser.id,
            indexedAt: new Date(),
        });

        const chunks = chunkPolicyText(policy.body);
        if (chunks.length > 0) {
            await db.insert(aiPolicyChunksTable).values(
                chunks.map((chunk) => ({
                    documentId,
                    chunkIndex: chunk.chunkIndex,
                    content: chunk.content,
                    heading: chunk.heading,
                    tokenEstimate: chunk.tokenEstimate,
                    embedding: mockEmbedText(chunk.content),
                })),
            );
            await db
                .update(aiPolicyDocumentsTable)
                .set({ chunkCount: chunks.length, updatedAt: new Date() })
                .where(eq(aiPolicyDocumentsTable.id, documentId));
        }
    }
    console.warn("Seeded sample INDEXED HR policy documents for Ask AI (mock embeddings).");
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
