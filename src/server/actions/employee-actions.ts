"use server";

import {
    createEmployeeSchema,
    employeeIdSchema,
    listDirectorySchema,
    setOnboardingTaskSchema,
    updateEmployeeSchema,
} from "@/features/employees/schemas";
import { z } from "zod";
import { secureAction } from "@/server/actions/secure";
import {
    completeOnboardingTask,
    createEmployee,
    getEmployeeProfile,
    getOrgChart,
    listDirectoryForActor,
    listEmployeeOptions,
    updateEmployee,
} from "@/server/services/employee-admin";

/** Company directory: public fields for every signed-in employee. Row-level access is decided per profile. */
export const getDirectoryAction = secureAction({
    permission: "directory:view",
    schema: listDirectorySchema,
    handler: ({ actor, input }) => listDirectoryForActor({ actor, filter: input }),
});

export const getEmployeeProfileAction = secureAction({
    permission: "directory:view",
    schema: employeeIdSchema,
    handler: ({ actor, input }) => getEmployeeProfile({ actor, employeeId: input.employeeId }),
});

export const createEmployeeAction = secureAction({
    permission: "employee:manage",
    schema: createEmployeeSchema,
    handler: async ({ actor, input }) => {
        const { employee, temporaryPassword } = await createEmployee({ actorUserId: actor.userId, input });
        // The temporary password is returned exactly once and is never stored in readable form.
        return {
            employeeId: employee.id,
            employeeCode: employee.employeeCode,
            workEmail: employee.workEmail,
            temporaryPassword,
        };
    },
});

export const updateEmployeeAction = secureAction({
    permission: "employee:manage",
    schema: updateEmployeeSchema,
    handler: async ({ actor, input }) => {
        const employee = await updateEmployee({ actorUserId: actor.userId, input });
        return { employeeId: employee.id };
    },
});

export const getOrgChartAction = secureAction({
    permission: "directory:view",
    schema: z.object({}),
    handler: () => getOrgChart(),
});

/** Pickers for reporting manager, team lead, buddy and department head. */
export const getEmployeeOptionsAction = secureAction({
    permission: ["employee:manage", "department:manage", "payroll:manage", "payroll:view:all"],
    schema: z.object({}),
    handler: () => listEmployeeOptions(),
});

export const setOnboardingTaskAction = secureAction({
    permission: "onboarding:manage",
    schema: setOnboardingTaskSchema,
    handler: async ({ actor, input }) => {
        await completeOnboardingTask({ actorUserId: actor.userId, taskId: input.taskId, completed: input.completed });
        return null;
    },
});
