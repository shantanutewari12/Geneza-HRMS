import { z } from "zod";
import { emailSchema } from "@/features/auth/schemas";
import { EMPLOYEE_STATUSES, EMPLOYMENT_TYPES, GENDERS } from "@/features/employees/constants";

/** Blank form inputs become `null` so optional columns are cleared rather than stored as "". */
const optionalText = (max: number) =>
    z
        .string()
        .trim()
        .max(max)
        .nullish()
        .transform((value) => (value ? value : null));

const optionalId = z
    .uuid()
    .nullish()
    .transform((value) => value ?? null);

const isRealDate = (value: string) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
};

/** Calendar day, `YYYY-MM-DD` (no time zone, matching the `date` column). */
export const dateOnlySchema = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
    .refine(isRealDate, "Enter a valid date");

const optionalDate = z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value : null))
    .pipe(dateOnlySchema.nullable());

const phoneSchema = optionalText(20).refine((value) => value === null || /^[+\d][\d\s-]{6,18}$/.test(value), {
    message: "Enter a valid phone number",
});

const firstNameSchema = z.string().trim().min(1, "Enter a first name").max(80);

const dateOfBirthSchema = optionalDate.refine(
    (value) => value === null || value < new Date().toISOString().slice(0, 10),
    {
        message: "Date of birth must be in the past",
    },
);

/** HR-controlled personal details. Visible only to HR and the employee themself. */
const personalFields = {
    phone: phoneSchema,
    personalEmail: optionalText(254).refine((value) => value === null || z.email().safeParse(value).success, {
        message: "Enter a valid email address",
    }),
    dateOfBirth: dateOfBirthSchema,
    gender: z
        .enum(GENDERS)
        .nullish()
        .transform((value) => value ?? null),
    addressLine: optionalText(200),
    city: optionalText(80),
    state: optionalText(80),
    postalCode: optionalText(12),
    emergencyContactName: optionalText(100),
    emergencyContactPhone: phoneSchema,
    emergencyContactRelation: optionalText(50),
};

export const createEmployeeSchema = z.object({
    firstName: firstNameSchema,
    lastName: optionalText(80),
    workEmail: emailSchema,
    dateOfJoining: dateOnlySchema,
    employmentType: z.enum(EMPLOYMENT_TYPES),
    departmentId: z.uuid("Select a department"),
    designationId: z.uuid("Select a designation"),
    managerId: optionalId,
    teamLeadId: optionalId,
    buddyId: optionalId,
    workLocation: optionalText(100),
    /** Also create a sign-in account (EMPLOYEE role) with a one-time temporary password. */
    createLogin: z.boolean().default(true),
    ...personalFields,
});

export const updateEmployeeSchema = z.object({
    employeeId: z.uuid(),
    firstName: firstNameSchema,
    lastName: optionalText(80),
    dateOfJoining: dateOnlySchema,
    employmentType: z.enum(EMPLOYMENT_TYPES),
    status: z.enum(EMPLOYEE_STATUSES),
    exitDate: optionalDate,
    departmentId: z.uuid("Select a department"),
    designationId: z.uuid("Select a designation"),
    managerId: optionalId,
    teamLeadId: optionalId,
    buddyId: optionalId,
    workLocation: optionalText(100),
    ...personalFields,
});

export const listDirectorySchema = z.object({
    page: z.number().int().positive().optional(),
    pageSize: z.number().int().positive().optional(),
    search: z.string().trim().max(100).optional(),
    departmentId: z.uuid().optional(),
    status: z.enum(EMPLOYEE_STATUSES).optional(),
    /** Only people the caller is allowed to open (their team, department, or everyone for HR). */
    accessibleOnly: z.boolean().optional(),
});

export const employeeIdSchema = z.object({ employeeId: z.uuid() });

export const setOnboardingTaskSchema = z.object({ taskId: z.uuid(), completed: z.boolean() });

export type CreateEmployeeInput = z.input<typeof createEmployeeSchema>;
export type CreateEmployeeData = z.output<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.input<typeof updateEmployeeSchema>;
export type UpdateEmployeeData = z.output<typeof updateEmployeeSchema>;
export type ListDirectoryInput = z.input<typeof listDirectorySchema>;
