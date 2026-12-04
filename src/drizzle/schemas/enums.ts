import { pgEnum } from "drizzle-orm/pg-core";
import { ANNOUNCEMENT_SCOPES } from "../../features/announcements/constants";
import {
    CORRECTION_STATUSES,
    PUNCH_KINDS,
    LOCATION_STATUSES,
    PUNCH_REVIEW_REASONS,
    PUNCH_SOURCES,
} from "../../features/attendance/constants";
import { USER_ROLES } from "../../features/auth/constants";
import { COMPANY_EVENT_SCOPES } from "../../features/calendar/constants";
import { DOCUMENT_CATEGORIES } from "../../features/documents/constants";
import { LEAVE_DAY_PARTS, LEAVE_STATUSES } from "../../features/leave/constants";
import {
    EMPLOYEE_STATUSES,
    EMPLOYMENT_TYPES,
    GENDERS,
    ONBOARDING_TASK_STATUSES,
} from "../../features/employees/constants";
import { PAYROLL_PERIOD_STATUSES, PAYSLIP_STATUSES } from "../../features/payroll/constants";
import { PROFILE_CHANGE_STATUSES } from "../../features/profile-requests/constants";
import { TIMESHEET_PERIOD_STATUSES, TIMESHEET_STATUSES } from "../../features/timesheets/constants";

export const userRoleEnum = pgEnum("user_role", USER_ROLES);
export const employmentTypeEnum = pgEnum("employment_type", EMPLOYMENT_TYPES);
export const employeeStatusEnum = pgEnum("employee_status", EMPLOYEE_STATUSES);
export const genderEnum = pgEnum("gender", GENDERS);
export const onboardingTaskStatusEnum = pgEnum("onboarding_task_status", ONBOARDING_TASK_STATUSES);
export const punchKindEnum = pgEnum("punch_kind", PUNCH_KINDS);
export const punchSourceEnum = pgEnum("punch_source", PUNCH_SOURCES);
export const locationStatusEnum = pgEnum("location_status", LOCATION_STATUSES);
export const punchReviewReasonEnum = pgEnum("punch_review_reason", PUNCH_REVIEW_REASONS);
export const correctionStatusEnum = pgEnum("correction_status", CORRECTION_STATUSES);
export const leaveStatusEnum = pgEnum("leave_status", LEAVE_STATUSES);
export const leaveDayPartEnum = pgEnum("leave_day_part", LEAVE_DAY_PARTS);
export const timesheetStatusEnum = pgEnum("timesheet_status", TIMESHEET_STATUSES);
export const timesheetPeriodStatusEnum = pgEnum("timesheet_period_status", TIMESHEET_PERIOD_STATUSES);
export const payrollPeriodStatusEnum = pgEnum("payroll_period_status", PAYROLL_PERIOD_STATUSES);
export const payslipStatusEnum = pgEnum("payslip_status", PAYSLIP_STATUSES);
export const documentCategoryEnum = pgEnum("document_category", DOCUMENT_CATEGORIES);
export const profileChangeStatusEnum = pgEnum("profile_change_status", PROFILE_CHANGE_STATUSES);
export const announcementScopeEnum = pgEnum("announcement_scope", ANNOUNCEMENT_SCOPES);
export const companyEventScopeEnum = pgEnum("company_event_scope", COMPANY_EVENT_SCOPES);
