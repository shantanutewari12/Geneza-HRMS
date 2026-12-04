import { pgEnum } from "drizzle-orm/pg-core";
import { ANNOUNCEMENT_SCOPES } from "../../features/announcements/constants";
import { ASSET_CATEGORIES, ASSET_STATUSES } from "../../features/assets/constants";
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
import { HELPDESK_CATEGORIES, HELPDESK_PRIORITIES, HELPDESK_STATUSES } from "../../features/helpdesk/constants";
import { AI_DOCUMENT_STATUSES, AI_MESSAGE_ROLES } from "../../features/ai-assistant/constants";
import { OFFBOARDING_CASE_STATUSES } from "../../features/offboarding/constants";
import { PAYROLL_PERIOD_STATUSES, PAYSLIP_STATUSES } from "../../features/payroll/constants";
import {
    GOAL_STATUSES,
    PERFORMANCE_CYCLE_STATUSES,
    PERFORMANCE_REVIEW_STATUSES,
} from "../../features/performance/constants";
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

export const helpdeskCategoryEnum = pgEnum("helpdesk_category", HELPDESK_CATEGORIES);
export const helpdeskPriorityEnum = pgEnum("helpdesk_priority", HELPDESK_PRIORITIES);
export const helpdeskStatusEnum = pgEnum("helpdesk_status", HELPDESK_STATUSES);
export const assetCategoryEnum = pgEnum("asset_category", ASSET_CATEGORIES);
export const assetStatusEnum = pgEnum("asset_status", ASSET_STATUSES);
export const performanceCycleStatusEnum = pgEnum("performance_cycle_status", PERFORMANCE_CYCLE_STATUSES);
export const goalStatusEnum = pgEnum("goal_status", GOAL_STATUSES);
export const performanceReviewStatusEnum = pgEnum("performance_review_status", PERFORMANCE_REVIEW_STATUSES);
export const offboardingCaseStatusEnum = pgEnum("offboarding_case_status", OFFBOARDING_CASE_STATUSES);
export const aiDocumentStatusEnum = pgEnum("ai_document_status", AI_DOCUMENT_STATUSES);
export const aiMessageRoleEnum = pgEnum("ai_message_role", AI_MESSAGE_ROLES);
