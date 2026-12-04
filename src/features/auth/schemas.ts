import { z } from "zod";
import { USER_ROLES } from "@/features/auth/constants";

const MAX_PASSWORD_BYTES = 72; // bcrypt ignores everything after 72 bytes

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254));

/** Strength policy for NEW passwords only. Existing passwords are checked as-is at login. */
export const passwordSchema = z
    .string()
    .min(6, "Use at least 6 characters")
    .refine((value) => new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES, "Use at most 72 characters");

export const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, "Enter your password").max(256),
});

export const changePasswordSchema = z
    .object({
        currentPassword: z.string().min(1, "Enter your current password").max(256),
        newPassword: passwordSchema,
        confirmPassword: z.string().min(1, "Confirm your new password"),
    })
    .refine((value) => value.newPassword === value.confirmPassword, {
        path: ["confirmPassword"],
        message: "Passwords do not match",
    })
    .refine((value) => value.newPassword !== value.currentPassword, {
        path: ["newPassword"],
        message: "Choose a password different from the current one",
    });

export const userRoleSchema = z.enum(USER_ROLES);

export const updateUserRolesSchema = z.object({
    userId: z.uuid(),
    roles: z.array(userRoleSchema).transform((roles) => [...new Set(roles)]),
});

export const setUserActiveSchema = z.object({ userId: z.uuid(), isActive: z.boolean() });

export const listUsersSchema = z.object({
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
    search: z.string().trim().max(100).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type UpdateUserRolesInput = z.infer<typeof updateUserRolesSchema>;
export type ListUsersInput = z.infer<typeof listUsersSchema>;
