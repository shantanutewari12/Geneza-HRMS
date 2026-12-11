"use server";

import { z } from "zod";
import {
    createDepartmentSchema,
    createDesignationSchema,
    updateDepartmentSchema,
    updateDesignationSchema,
} from "@/features/organization/schemas";
import { secureAction } from "@/server/actions/secure";
import { listDepartments, listDesignations } from "@/server/database/data-store/organization";
import {
    createDepartment,
    createDesignation,
    updateDepartment,
    updateDesignation,
} from "@/server/services/organization-admin";

const empty = z.object({});

export const getDepartmentsAction = secureAction({
    permission: "directory:view",
    schema: empty,
    handler: () => listDepartments(),
});

export const getDesignationsAction = secureAction({
    permission: ["directory:view", "employee:manage", "department:manage"],
    schema: empty,
    handler: () => listDesignations(),
});

export const createDepartmentAction = secureAction({
    permission: "department:manage",
    schema: createDepartmentSchema,
    handler: async ({ actor, input }) => {
        const department = await createDepartment({ actorUserId: actor.userId, input });
        return { departmentId: department.id };
    },
});

export const updateDepartmentAction = secureAction({
    permission: "department:manage",
    schema: updateDepartmentSchema,
    handler: async ({ actor, input }) => {
        const department = await updateDepartment({ actorUserId: actor.userId, input });
        return { departmentId: department.id };
    },
});

export const createDesignationAction = secureAction({
    permission: "department:manage",
    schema: createDesignationSchema,
    handler: async ({ actor, input }) => {
        const designation = await createDesignation({ actorUserId: actor.userId, input });
        return { designationId: designation.id };
    },
});

export const updateDesignationAction = secureAction({
    permission: "department:manage",
    schema: updateDesignationSchema,
    handler: async ({ actor, input }) => {
        const designation = await updateDesignation({ actorUserId: actor.userId, input });
        return { designationId: designation.id };
    },
});
