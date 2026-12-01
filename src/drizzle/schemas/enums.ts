import { pgEnum } from "drizzle-orm/pg-core";
import { USER_ROLES } from "../../features/auth/constants";
import {
    EMPLOYEE_STATUSES,
    EMPLOYMENT_TYPES,
    GENDERS,
    ONBOARDING_TASK_STATUSES,
} from "../../features/employees/constants";

export const userRoleEnum = pgEnum("user_role", USER_ROLES);
export const employmentTypeEnum = pgEnum("employment_type", EMPLOYMENT_TYPES);
export const employeeStatusEnum = pgEnum("employee_status", EMPLOYEE_STATUSES);
export const genderEnum = pgEnum("gender", GENDERS);
export const onboardingTaskStatusEnum = pgEnum("onboarding_task_status", ONBOARDING_TASK_STATUSES);
