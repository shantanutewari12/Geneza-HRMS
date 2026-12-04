import "server-only";
import { evaluateDay, summariseDays } from "@/features/attendance/utils/attendance-rules";
import { addDays, istDateKey, monthKeyOf, monthRange } from "@/features/attendance/utils/ist";
import { EMPLOYEE_STATUS_LABELS, type EmployeeStatus } from "@/features/employees/constants";
import { LEAVE_STATUS_LABELS } from "@/features/leave/constants";
import { leaveByDay } from "@/features/leave/utils/leave-days";
import type {
    AttendanceReportInput,
    EmployeeDistributionInput,
    ExportAttendanceReportInput,
    LeaveReportInput,
    PayrollReportInput,
    TimesheetReportInput,
} from "@/features/reports/schemas";
import { TIMESHEET_STATUS_LABELS } from "@/features/timesheets/constants";
import { ForbiddenError } from "@/lib/errors";
import { getTotalPages, normalizePagination } from "@/lib/pagination";
import type { Actor } from "@/server/access-control/actor";
import {
    listAttendanceEmployees,
    listHolidaysInRange,
    listPunchesForEmployees,
} from "@/server/database/data-store/attendance";
import { employeeScopeCondition } from "@/server/database/data-store/employee-scope-filter";
import {
    countEmployeesByDepartment,
    countEmployeesByStatus,
    listDirectory,
} from "@/server/database/data-store/employees";
import { summariseLeaveRequests } from "@/server/database/data-store/leave";
import {
    countPayslipsByStatus,
    listPayrollPeriodRows,
    listPayslipsForPeriod,
} from "@/server/database/data-store/payroll";
import {
    findTimesheetByEmployeePeriod,
    listOpenPeriods,
    listPeriodRows,
} from "@/server/database/data-store/timesheets";
import { listApprovedLeaveSpans } from "@/server/services/leave";
import {
    canViewEmployeeDistribution,
    requirePayrollReport,
    requireReportView,
    resolveEmployeeDistributionScope,
    resolveReportScope,
} from "@/server/services/report-scope";

type Clock = { now?: Date };

export async function getAttendanceSummaryReport({
    actor,
    input,
    now = new Date(),
}: {
    actor: Actor;
    input: AttendanceReportInput;
} & Clock) {
    requireReportView(actor);
    const month = input.month ?? monthKeyOf(istDateKey(now));
    const { from, to } = monthRange(month);
    const { page, pageSize, offset } = normalizePagination({ page: input.page, pageSize: input.pageSize ?? 50 });
    const scope = resolveReportScope(actor);

    const { items: people, total } = await listAttendanceEmployees({
        scopeCondition: employeeScopeCondition(scope),
        from,
        to,
        departmentId: input.departmentId,
        offset,
        limit: pageSize,
    });

    const employeeIds = people.map((person) => person.id);
    const [punches, holidays, leaveSpans] = await Promise.all([
        listPunchesForEmployees(employeeIds, from, to),
        listHolidaysInRange(from, to),
        listApprovedLeaveSpans({ employeeIds, from, to }),
    ]);
    const holidayMap = new Map(holidays.map((holiday) => [holiday.date, holiday.name]));
    const punchesByEmployee = new Map<string, typeof punches>();
    for (const punch of punches) {
        punchesByEmployee.set(punch.employeeId, [...(punchesByEmployee.get(punch.employeeId) ?? []), punch]);
    }
    const leaveByEmployee = new Map<string, typeof leaveSpans>();
    for (const span of leaveSpans) {
        leaveByEmployee.set(span.employeeId, [...(leaveByEmployee.get(span.employeeId) ?? []), span]);
    }

    const today = istDateKey(now);
    const items = people.map((person) => {
        const ownPunches = punchesByEmployee.get(person.id) ?? [];
        const byDate = new Map<string, typeof ownPunches>();
        for (const punch of ownPunches) byDate.set(punch.workDate, [...(byDate.get(punch.workDate) ?? []), punch]);
        const leave = leaveByDay(leaveByEmployee.get(person.id) ?? [], from, to);
        const days = [];
        for (let date = from; date <= to; date = addDays(date, 1)) {
            const dayPunches = byDate.get(date) ?? [];
            days.push(
                evaluateDay({
                    date,
                    punches: dayPunches.map((punch) => ({ kind: punch.kind, at: punch.punchedAt })),
                    today,
                    now,
                    holidayName: holidayMap.get(date) ?? null,
                    leave: leave.get(date) ?? null,
                    employment: { joinDate: person.dateOfJoining, exitDate: person.exitDate },
                }),
            );
        }
        const summary = summariseDays(days);
        return {
            id: person.id,
            employeeCode: person.employeeCode,
            name: [person.firstName, person.lastName].filter(Boolean).join(" "),
            departmentName: person.departmentName,
            present: summary.present,
            halfDay: summary.halfDay,
            absent: summary.absent,
            late: summary.late,
            onLeave: summary.onLeave,
            holidays: summary.holidays,
            presentEquivalent: summary.presentEquivalent,
            summary,
        };
    });

    const totals = items.reduce(
        (acc, row) => ({
            present: acc.present + row.summary.present + row.summary.halfDay * 0.5,
            absent: acc.absent + row.summary.absent,
            late: acc.late + row.summary.late,
            onLeave: acc.onLeave + row.summary.onLeave,
            holidays: acc.holidays + row.summary.holidays,
            workingDays: acc.workingDays + row.summary.workingDays,
        }),
        { present: 0, absent: 0, late: 0, onLeave: 0, holidays: 0, workingDays: 0 },
    );

    return {
        month,
        totals,
        items: items.map(({ summary: _summary, ...row }) => row),
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
    };
}

export async function exportAttendanceSummaryCsv({
    actor,
    input,
    now = new Date(),
}: {
    actor: Actor;
    input: ExportAttendanceReportInput;
} & Clock) {
    const report = await getAttendanceSummaryReport({
        actor,
        input: { ...input, page: 1, pageSize: 2000 },
        now,
    });
    const header = [
        "Employee code",
        "Name",
        "Department",
        "Present",
        "Half day",
        "Absent",
        "Late",
        "On leave",
        "Holidays",
    ];
    const lines = [
        header.join(","),
        ...report.items.map((row) =>
            [
                row.employeeCode,
                csvEscape(row.name),
                csvEscape(row.departmentName ?? ""),
                row.present,
                row.halfDay,
                row.absent,
                row.late,
                row.onLeave,
                row.holidays,
            ].join(","),
        ),
    ];
    return {
        fileName: `attendance-summary-${report.month}.csv`,
        contentType: "text/csv; charset=utf-8",
        body: lines.join("\n"),
    };
}

function csvEscape(value: string) {
    if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
    return value;
}

export async function getLeaveSummaryReport({
    actor,
    input,
    now = new Date(),
}: {
    actor: Actor;
    input: LeaveReportInput;
} & Clock) {
    requireReportView(actor);
    const scope = resolveReportScope(actor);
    const today = istDateKey(now);
    const year = input.year ?? Number(today.slice(0, 4));
    const range = input.month ? monthRange(input.month) : undefined;
    const summary = await summariseLeaveRequests({
        scopeCondition: employeeScopeCondition(scope),
        from: range?.from,
        to: range?.to,
        year: range ? undefined : year,
    });

    return {
        month: input.month ?? null,
        year,
        byStatus: summary.byStatus.map((row) => ({
            ...row,
            label: LEAVE_STATUS_LABELS[row.status],
        })),
        byType: summary.byType,
        totalRequests: summary.byStatus.reduce((sum, row) => sum + row.count, 0),
        totalDays: summary.byStatus.reduce((sum, row) => sum + row.days, 0),
    };
}

export async function getTimesheetSummaryReport({ actor, input }: { actor: Actor; input: TimesheetReportInput }) {
    requireReportView(actor);
    const scope = resolveReportScope(actor);
    const open = await listOpenPeriods();
    const periods =
        input.periodId != null
            ? (await listPeriodRows({ limit: 100 })).items.filter((period) => period.id === input.periodId)
            : open;
    if (periods.length === 0) {
        return {
            periods: [] as { id: string; label: string }[],
            submitted: 0,
            approved: 0,
            rejected: 0,
            missing: 0,
            rows: [] as {
                employeeId: string;
                employeeCode: string;
                name: string;
                departmentName: string | null;
                periodLabel: string;
                status: string;
                statusLabel: string;
                totalMinutes: number;
            }[],
        };
    }

    const { items: people } = await listDirectory({
        offset: 0,
        limit: 2000,
        excludeExited: true,
        departmentId: input.departmentId,
        scopeCondition: employeeScopeCondition(scope),
    });

    const rows: {
        employeeId: string;
        employeeCode: string;
        name: string;
        departmentName: string | null;
        periodLabel: string;
        status: string;
        statusLabel: string;
        totalMinutes: number;
    }[] = [];

    let submitted = 0;
    let approved = 0;
    let rejected = 0;
    let missing = 0;

    for (const person of people) {
        for (const period of periods) {
            const sheet = await findTimesheetByEmployeePeriod(person.id, period.id);
            const status = sheet?.status ?? "MISSING";
            if (status === "SUBMITTED") submitted += 1;
            else if (status === "APPROVED") approved += 1;
            else if (status === "REJECTED") rejected += 1;
            else missing += 1;

            rows.push({
                employeeId: person.id,
                employeeCode: person.employeeCode,
                name: [person.firstName, person.lastName].filter(Boolean).join(" "),
                departmentName: person.departmentName,
                periodLabel: period.label,
                status,
                statusLabel:
                    status === "MISSING"
                        ? "Missing"
                        : TIMESHEET_STATUS_LABELS[status as keyof typeof TIMESHEET_STATUS_LABELS],
                totalMinutes: sheet?.totalMinutes ?? 0,
            });
        }
    }

    return {
        periods: periods.map((period) => ({ id: period.id, label: period.label })),
        submitted,
        approved,
        rejected,
        missing,
        rows,
    };
}

export async function getEmployeeDistributionReport({
    actor,
    input,
}: {
    actor: Actor;
    input: EmployeeDistributionInput;
}) {
    if (!canViewEmployeeDistribution(actor)) {
        throw new ForbiddenError("You do not have permission to view employee distribution.");
    }
    const scope = resolveEmployeeDistributionScope(actor);
    const scopeCondition = employeeScopeCondition(scope);
    const [byDepartment, byStatus] = await Promise.all([
        countEmployeesByDepartment({ scopeCondition, excludeExited: true }),
        countEmployeesByStatus({ scopeCondition }),
    ]);

    const departments = input.departmentId
        ? byDepartment.filter((row) => row.departmentId === input.departmentId)
        : byDepartment;

    return {
        byDepartment: departments,
        byStatus: byStatus.map((row) => ({
            status: row.status,
            label: EMPLOYEE_STATUS_LABELS[row.status as EmployeeStatus] ?? row.status,
            count: row.count,
        })),
        total: departments.reduce((sum, row) => sum + row.count, 0),
    };
}

export async function getPayrollRecordsReport({ actor, input }: { actor: Actor; input: PayrollReportInput }) {
    requirePayrollReport(actor);
    const periods = await listPayrollPeriodRows({ limit: 24 });
    const period =
        input.periodId != null
            ? (periods.items.find((row) => row.id === input.periodId) ?? null)
            : (periods.items.find((row) => row.status === "OPEN") ?? periods.items[0] ?? null);

    if (!period) {
        return {
            period: null,
            draft: 0,
            published: 0,
            items: [] as {
                id: string;
                employeeCode: string;
                employeeName: string;
                status: string;
                net: number;
            }[],
            periods: periods.items.map((row) => ({ id: row.id, label: row.label, status: row.status })),
        };
    }

    const { page, pageSize, offset } = normalizePagination({ page: 1, pageSize: 100 });
    const { items, total } = await listPayslipsForPeriod({ periodId: period.id, offset, limit: pageSize });
    const [draft, published] = await Promise.all([
        countPayslipsByStatus({ periodIds: [period.id], status: "DRAFT" }),
        countPayslipsByStatus({ periodIds: [period.id], status: "PUBLISHED" }),
    ]);

    return {
        period: { id: period.id, label: period.label, status: period.status },
        draft,
        published,
        total,
        page,
        pageSize,
        totalPages: getTotalPages(total, pageSize),
        items: items.map((row) => ({
            id: row.id,
            employeeCode: row.employeeCode,
            employeeName: [row.employeeFirstName, row.employeeLastName].filter(Boolean).join(" "),
            status: row.status,
            net: Number(row.net),
        })),
        periods: periods.items.map((row) => ({ id: row.id, label: row.label, status: row.status })),
    };
}

/** Thin re-export so tests can assert attendance evaluation helpers remain available. */
export { summariseDays };
