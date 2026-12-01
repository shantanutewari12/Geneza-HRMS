import { z } from "zod";

const optionalText = (max: number) =>
    z
        .string()
        .trim()
        .max(max)
        .nullish()
        .transform((value) => (value ? value : null));

const nameSchema = z.string().trim().min(2, "Enter at least 2 characters").max(80);

/** Short, uppercase, stable identifier (e.g. ENG). */
const codeSchema = z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, "Use 2 to 10 letters or numbers");

export const createDepartmentSchema = z.object({
    name: nameSchema,
    code: codeSchema,
    description: optionalText(300),
    headEmployeeId: z
        .uuid()
        .nullish()
        .transform((value) => value ?? null),
});

export const updateDepartmentSchema = createDepartmentSchema.extend({
    departmentId: z.uuid(),
    isActive: z.boolean(),
});

export const createDesignationSchema = z.object({ name: nameSchema });

export const updateDesignationSchema = createDesignationSchema.extend({
    designationId: z.uuid(),
    isActive: z.boolean(),
});

export type CreateDepartmentInput = z.input<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.input<typeof updateDepartmentSchema>;
export type CreateDesignationInput = z.input<typeof createDesignationSchema>;
export type UpdateDesignationInput = z.input<typeof updateDesignationSchema>;
