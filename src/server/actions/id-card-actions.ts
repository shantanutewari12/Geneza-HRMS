"use server";

import { z } from "zod";
import { employeeIdParamSchema, updateBloodGroupSchema, uploadEmployeePhotoSchema } from "@/features/id-card/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    getEmployeeIdCard,
    getMyIdCard,
    updateEmployeeBloodGroup,
    uploadEmployeePhoto,
} from "@/server/services/id-card";

export const getMyIdCardAction = secureAction({
    permission: "employee:view:self",
    schema: z.object({}),
    handler: ({ actor }) => getMyIdCard({ actor }),
});

export const getEmployeeIdCardAction = secureAction({
    permission: ["employee:manage", "employee:view:all", "employee:view:self"],
    schema: employeeIdParamSchema,
    handler: ({ actor, input }) => getEmployeeIdCard({ actor, employeeId: input.employeeId }),
});

export const updateBloodGroupAction = secureAction({
    permission: "employee:manage",
    schema: updateBloodGroupSchema,
    handler: ({ actor, input }) => updateEmployeeBloodGroup({ actor, input }),
});

export const uploadEmployeePhotoAction = secureAction({
    permission: "employee:manage",
    schema: uploadEmployeePhotoSchema,
    handler: ({ actor, input }) => uploadEmployeePhoto({ actor, input }),
});
