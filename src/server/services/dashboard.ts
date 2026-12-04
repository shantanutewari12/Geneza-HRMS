import "server-only";
import { summariseDays } from "@/features/attendance/utils/attendance-rules";
import { addDays, istDateKey, monthKeyOf, monthRange } from "@/features/attendance/utils/ist";
import { ForbiddenError } from "@/lib/errors";
import type { Actor } from "@/server/access-control/actor";
import { resolveEmployeeScope } from "@/server/access-control/employee-scope";
import { listCorrections, listFlaggedPunches, listHolidaysInRange } from "@/server/database/data-store/attendance";
import { employeeScopeCondition } from "@/server/database/data-store/employee-scope-filter";
import {
    countEmployeesMatching,
    countIncompleteOnboardingEmployees,
    listDirectory,
} from "@/server/database/data-store/employees";
import { countPendingLeaveRequests, listLeaveRequestRows } from "@/server/database/data-store/leave";
import {
    countPayrollPeriodsByStatus,
    countPayslipsByStatus,
    listPayrollPeriodRows,
} from "@/server/database/data-store/payroll";
import { listProfileChangeRequests } from "@/server/database/data-store/self-service";
import { getDatabaseHealth } from "@/server/database/health-probe";
import { getAnnouncementUnreadCount } from "@/server/services/announcements";
import { getAssetDashboardCounts } from "@/server/services/assets";
import { getAttendanceMonth, getDailyRoster } from "@/server/services/attendance";
import { getHelpdeskDashboardCounts } from "@/server/services/helpdesk";
import { getOffboardingDashboardCounts } from "@/server/services/offboarding";
import { countOpenTimesheetWorkload, countPendingTimesheetApprovals } from "@/server/services/timesheets";

type Clock = { now?: Date };

const LEAVE_APPROVE = [
    "leave:approve:delegated",
    "leave:approve:team",
    "leave:approve:department",
    "leave:approve:all",
] as const;

const TIMESHEET_APPROVE = [
    "timesheet:approve:delegated",
    "timesheet:approve:team",
    "timesheet:approve:department",
    "timesheet:approve:all",
] as const;

const TEAM_VIEW = ["employee:view:team", "employee:view:department", "employee:view:all"] as const;
const ATTENDANCE_TEAM = ["attendance:view:team", "attendance:view:department", "attendance:view:all"] as const;

function hasAny(actor: Actor, permissions: readonly string[]) {
    return permissions.some((permission) => actor.permissions.has(permission as never));
}

export type DashboardOverview = {
    roles: string[];
    employee: {
        enabled: boolean;
        month: string;
        attendanceSummary: ReturnType<typeof summariseDays> | null;
        upcomingHolidays: { date: string; name: string }[];
        pendingOwnLeaves: number;
        unreadAnnouncements: number;
        openHelpdeskTickets: number;
        assignedAssets: number;
    };
    team: {
        enabled: boolean;
        memberCount: number;
        todayAttendance: { present: number; absent: number; onLeave: number; late: number; total: number } | null;
        pendingLeaveApprovals: number;
        pendingTimesheetApprovals: number;
        openTimesheetWorkload: number;
        upcomingTeamLeaves: { employeeName: string; startDate: string; endDate: string }[];
    };
    hr: {
        enabled: boolean;
        totalEmployees: number;
        activeEmployees: number;
        newJoiners30d: number;
        onboardingIncomplete: number;
        pendingProfileChanges: number;
        pendingCorrections: number;
        flaggedPunches: number;
        unreadAnnouncements: number;
        leavePendingAll: number;
        attendanceToday: { present: number; absent: number; onLeave: number; late: number; total: number } | null;
        openHelpdeskTickets: number;
        openOffboardingCases: number;
    };
    payroll: {
        enabled: boolean;
        openPeriods: number;
        closedPeriods: number;
        draftPayslips: number;
        publishedPayslips: number;
        openPeriodLabels: string[];
    };
    system: {
        enabled: boolean;
        databaseStatus: "up" | "down" | null;
        databaseLatencyMs: number | null;
        shortcuts: { title: string; href: string }[];
    };
    queues: {
        leaveApprovals: number;
        timesheetApprovals: number;
        profileChanges: number;
        attendanceFlags: number;
    };
};

async function teamMemberCount(actor: Actor): Promise<number> {
    if (!hasAny(actor, TEAM_VIEW)) return 0;
    const scope = resolveEmployeeScope(actor, "employee", "view");
    const scoped = { ...scope, selfEmployeeId: null as string | null };
    return countEmployeesMatching({
        scopeCondition: employeeScopeCondition(scoped),
        excludeExited: true,
        excludeEmployeeId: actor.employeeId,
    });
}

async function todayAttendanceSnapshot(actor: Actor, today: string) {
    if (!hasAny(actor, ATTENDANCE_TEAM)) return null;
    try {
        const roster = await getDailyRoster({ actor, query: { date: today, page: 1, pageSize: 1000 } });
        return {
            present: roster.counts.present + roster.counts.halfDay,
            absent: roster.counts.absent + roster.counts.incomplete,
            onLeave: roster.counts.onLeave,
            late: roster.counts.late,
            total: roster.total,
        };
    } catch {
        return null;
    }
}

export async function getDashboardOverview({
    actor,
    now = new Date(),
}: { actor: Actor } & Clock): Promise<DashboardOverview> {
    const today = istDateKey(now);
    const month = monthKeyOf(today);
    const joinCutoff = addDays(today, -30);

    const canApproveLeave = hasAny(actor, LEAVE_APPROVE);
    const canApproveTimesheet = hasAny(actor, TIMESHEET_APPROVE);
    const isHr = actor.permissions.has("employee:manage") || actor.permissions.has("onboarding:manage");
    const isPayroll = actor.permissions.has("payroll:manage") || actor.permissions.has("report:view:payroll");
    const isSystem = actor.permissions.has("system:configure");
    const hasTeam =
        hasAny(actor, TEAM_VIEW) || canApproveLeave || canApproveTimesheet || hasAny(actor, ATTENDANCE_TEAM);
    const hasEmployee = Boolean(actor.employeeId);

    const [
        employeeAttendance,
        upcomingHolidays,
        pendingOwnLeaves,
        unreadAnnouncements,
        memberCount,
        todayTeamAttendance,
        pendingLeaveApprovals,
        pendingTimesheetApprovals,
        openTimesheetWorkload,
        upcomingTeamLeaves,
        totalEmployees,
        activeEmployees,
        newJoiners30d,
        onboardingIncomplete,
        pendingProfileChanges,
        pendingCorrections,
        flaggedPunches,
        leavePendingAll,
        hrAttendanceToday,
        openPeriods,
        closedPeriods,
        openPeriodRows,
        database,
        helpdeskCounts,
        assetCounts,
        offboardingCounts,
    ] = await Promise.all([
        hasEmployee
            ? getAttendanceMonth({ actor, query: { month }, now })
                  .then((result) => summariseDays(result.days))
                  .catch(() => null)
            : Promise.resolve(null),
        hasEmployee
            ? listHolidaysInRange(today, addDays(today, 45)).then((rows) =>
                  rows.slice(0, 5).map((row) => ({ date: row.date, name: row.name })),
              )
            : Promise.resolve([]),
        hasEmployee && actor.employeeId
            ? listLeaveRequestRows({
                  offset: 0,
                  limit: 1,
                  employeeId: actor.employeeId,
                  status: "PENDING",
              }).then((result) => result.total)
            : Promise.resolve(0),
        hasEmployee || actor.permissions.has("announcement:view")
            ? getAnnouncementUnreadCount({ actor })
                  .then((result) => result.unread)
                  .catch(() => 0)
            : Promise.resolve(0),
        hasTeam ? teamMemberCount(actor) : Promise.resolve(0),
        hasTeam ? todayAttendanceSnapshot(actor, today) : Promise.resolve(null),
        canApproveLeave
            ? countPendingLeaveRequests({
                  scopeCondition: employeeScopeCondition(resolveEmployeeScope(actor, "leave", "approve")),
                  excludeEmployeeId: actor.employeeId,
              })
            : Promise.resolve(0),
        canApproveTimesheet ? countPendingTimesheetApprovals({ actor }) : Promise.resolve(0),
        hasTeam ? countOpenTimesheetWorkload({ actor }) : Promise.resolve(0),
        canApproveLeave || hasAny(actor, ["leave:view:team", "leave:view:department", "leave:view:all"])
            ? listLeaveRequestRows({
                  offset: 0,
                  limit: 5,
                  scopeCondition: employeeScopeCondition(resolveEmployeeScope(actor, "leave", "view")),
                  excludeEmployeeId: actor.employeeId,
                  status: "APPROVED",
              }).then((result) =>
                  result.items
                      .filter((item) => item.endDate >= today && item.startDate <= addDays(today, 14))
                      .slice(0, 5)
                      .map((item) => ({
                          employeeName: item.employeeName,
                          startDate: item.startDate,
                          endDate: item.endDate,
                      })),
              )
            : Promise.resolve([]),
        isHr ? countEmployeesMatching({ excludeExited: true }) : Promise.resolve(0),
        isHr ? countEmployeesMatching({ status: "ACTIVE" }) : Promise.resolve(0),
        isHr ? countEmployeesMatching({ joinedOnOrAfter: joinCutoff, excludeExited: true }) : Promise.resolve(0),
        isHr ? countIncompleteOnboardingEmployees() : Promise.resolve(0),
        actor.permissions.has("employee:manage")
            ? listProfileChangeRequests({ status: "PENDING", offset: 0, limit: 1 }).then((r) => r.total)
            : Promise.resolve(0),
        actor.permissions.has("attendance:correct")
            ? listCorrections({ offset: 0, limit: 1, status: "PENDING" }).then((r) => r.total)
            : Promise.resolve(0),
        actor.permissions.has("attendance:correct")
            ? listFlaggedPunches({ offset: 0, limit: 1, includeReviewed: false }).then((r) => r.total)
            : Promise.resolve(0),
        isHr
            ? countPendingLeaveRequests({
                  scopeCondition: employeeScopeCondition({
                      all: true,
                      selfEmployeeId: null,
                      managedBy: null,
                      ledBy: null,
                      departmentIds: [],
                  }),
                  excludeEmployeeId: null,
              })
            : Promise.resolve(0),
        isHr ? todayAttendanceSnapshot(actor, today) : Promise.resolve(null),
        isPayroll ? countPayrollPeriodsByStatus("OPEN") : Promise.resolve(0),
        isPayroll ? countPayrollPeriodsByStatus("CLOSED") : Promise.resolve(0),
        isPayroll ? listPayrollPeriodRows({ status: "OPEN", limit: 5 }) : Promise.resolve({ items: [], total: 0 }),
        isSystem ? getDatabaseHealth() : Promise.resolve(null),
        hasEmployee || actor.permissions.has("helpdesk:manage")
            ? getHelpdeskDashboardCounts({ actor }).catch(() => ({ openMine: 0, openAll: 0 }))
            : Promise.resolve({ openMine: 0, openAll: 0 }),
        hasEmployee
            ? getAssetDashboardCounts({ actor }).catch(() => ({ assigned: 0 }))
            : Promise.resolve({ assigned: 0 }),
        isHr
            ? getOffboardingDashboardCounts({ actor }).catch(() => ({ openCases: 0 }))
            : Promise.resolve({ openCases: 0 }),
    ]);

    const openPeriodIds = openPeriodRows.items.map((period) => period.id);
    const [draftPayslips, publishedPayslips] = isPayroll
        ? await Promise.all([
              countPayslipsByStatus({ periodIds: openPeriodIds, status: "DRAFT" }),
              countPayslipsByStatus({ periodIds: openPeriodIds, status: "PUBLISHED" }),
          ])
        : [0, 0];

    return {
        roles: [...actor.roles],
        employee: {
            enabled: hasEmployee,
            month,
            attendanceSummary: employeeAttendance,
            upcomingHolidays,
            pendingOwnLeaves,
            unreadAnnouncements,
            openHelpdeskTickets: helpdeskCounts.openMine,
            assignedAssets: assetCounts.assigned,
        },
        team: {
            enabled: hasTeam,
            memberCount,
            todayAttendance: todayTeamAttendance,
            pendingLeaveApprovals,
            pendingTimesheetApprovals,
            openTimesheetWorkload,
            upcomingTeamLeaves,
        },
        hr: {
            enabled: isHr,
            totalEmployees,
            activeEmployees,
            newJoiners30d,
            onboardingIncomplete,
            pendingProfileChanges,
            pendingCorrections,
            flaggedPunches,
            unreadAnnouncements,
            leavePendingAll,
            attendanceToday: hrAttendanceToday,
            openHelpdeskTickets: helpdeskCounts.openAll,
            openOffboardingCases: offboardingCounts.openCases,
        },
        payroll: {
            enabled: isPayroll,
            openPeriods,
            closedPeriods,
            draftPayslips,
            publishedPayslips,
            openPeriodLabels: openPeriodRows.items.map((period) => period.label),
        },
        system: {
            enabled: isSystem,
            databaseStatus: database?.status ?? null,
            databaseLatencyMs: database?.status === "up" ? database.latencyMs : null,
            shortcuts: isSystem
                ? [
                      { title: "Users & roles", href: "/admin/users" },
                      { title: "Departments", href: "/admin/organization" },
                      { title: "Audit logs", href: "/admin/audit-logs" },
                  ]
                : [],
        },
        queues: {
            leaveApprovals: pendingLeaveApprovals,
            timesheetApprovals: pendingTimesheetApprovals,
            profileChanges: pendingProfileChanges,
            attendanceFlags: pendingCorrections + flaggedPunches,
        },
    };
}

export type ApprovalQueueSummary = {
    leave: number;
    timesheet: number;
    profile: number;
    attendance: number;
    canApproveLeave: boolean;
    canApproveTimesheet: boolean;
    canManageEmployees: boolean;
    canCorrectAttendance: boolean;
};

export async function getApprovalQueueSummary({ actor }: { actor: Actor }): Promise<ApprovalQueueSummary> {
    const canApproveLeave = hasAny(actor, LEAVE_APPROVE);
    const canApproveTimesheet = hasAny(actor, TIMESHEET_APPROVE);
    const canManageEmployees = actor.permissions.has("employee:manage");
    const canCorrectAttendance = actor.permissions.has("attendance:correct");

    const [leave, timesheet, profile, corrections, flagged] = await Promise.all([
        canApproveLeave
            ? countPendingLeaveRequests({
                  scopeCondition: employeeScopeCondition(resolveEmployeeScope(actor, "leave", "approve")),
                  excludeEmployeeId: actor.employeeId,
              })
            : Promise.resolve(0),
        canApproveTimesheet ? countPendingTimesheetApprovals({ actor }) : Promise.resolve(0),
        canManageEmployees
            ? listProfileChangeRequests({ status: "PENDING", offset: 0, limit: 1 }).then((r) => r.total)
            : Promise.resolve(0),
        canCorrectAttendance
            ? listCorrections({ offset: 0, limit: 1, status: "PENDING" }).then((r) => r.total)
            : Promise.resolve(0),
        canCorrectAttendance
            ? listFlaggedPunches({ offset: 0, limit: 1, includeReviewed: false }).then((r) => r.total)
            : Promise.resolve(0),
    ]);

    return {
        leave,
        timesheet,
        profile,
        attendance: corrections + flagged,
        canApproveLeave,
        canApproveTimesheet,
        canManageEmployees,
        canCorrectAttendance,
    };
}

export async function getTeamOverview({ actor, now = new Date() }: { actor: Actor } & Clock) {
    if (!hasAny(actor, TEAM_VIEW) && !hasAny(actor, ATTENDANCE_TEAM)) {
        throw new ForbiddenError("You do not have a team to overview.");
    }

    const today = istDateKey(now);
    const scope = resolveEmployeeScope(actor, "employee", "view");
    const scoped = { ...scope, selfEmployeeId: null as string | null };
    const { items, total } = await listDirectory({
        offset: 0,
        limit: 100,
        excludeExited: true,
        scopeCondition: employeeScopeCondition(scoped),
    });
    const members = items.filter((person) => person.id !== actor.employeeId);
    const attendance = await todayAttendanceSnapshot(actor, today);
    const pendingLeave = hasAny(actor, LEAVE_APPROVE)
        ? await countPendingLeaveRequests({
              scopeCondition: employeeScopeCondition(resolveEmployeeScope(actor, "leave", "approve")),
              excludeEmployeeId: actor.employeeId,
          })
        : 0;
    const pendingTimesheet = hasAny(actor, TIMESHEET_APPROVE) ? await countPendingTimesheetApprovals({ actor }) : 0;

    return {
        memberCount: members.length || total,
        members: members.map((person) => ({
            id: person.id,
            employeeCode: person.employeeCode,
            name: [person.firstName, person.lastName].filter(Boolean).join(" "),
            departmentName: person.departmentName,
            designationName: person.designationName,
            status: person.status,
        })),
        todayAttendance: attendance,
        pendingLeaveApprovals: pendingLeave,
        pendingTimesheetApprovals: pendingTimesheet,
        month: monthKeyOf(today),
        monthRange: monthRange(monthKeyOf(today)),
    };
}
