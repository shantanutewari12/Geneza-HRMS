import { pgEnum } from "drizzle-orm/pg-core";
import { USER_ROLES } from "../../features/auth/constants";

export const userRoleEnum = pgEnum("user_role", USER_ROLES);
