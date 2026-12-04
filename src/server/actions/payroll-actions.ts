"use server";

import { z } from "zod";
import {
    createPayrollPeriodSchema,
    listMyPayslipsSchema,
    listPayrollPeriodsSchema,
    listPeriodPayslipsSchema,
    payslipIdSchema,
    payrollPeriodIdSchema,
    upsertPayslipSchema,
} from "@/features/payroll/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    closePayrollPeriod,
    createPayrollPeriod,
    getMyPayslip,
    getPayrollSnapshot,
    getPayslipForAdmin,
    listMyPayslips,
    listPayrollPeriods,
    listPeriodPayslips,
    publishPayslip,
    unpublishPayslip,
    upsertPayslip,
} from "@/server/services/payroll";

export const getPayrollPeriodsAction = secureAction({
    permission: ["payroll:manage", "payroll:view:self"],
    schema: listPayrollPeriodsSchema,
    handler: ({ actor, input }) => listPayrollPeriods({ actor, filter: input }),
});

export const createPayrollPeriodAction = secureAction({
    permission: "payroll:manage",
    schema: createPayrollPeriodSchema,
    handler: async ({ actor, input }) => {
        const period = await createPayrollPeriod({ actor, input });
        return { periodId: period.id, label: period.label };
    },
});

export const closePayrollPeriodAction = secureAction({
    permission: "payroll:manage",
    schema: payrollPeriodIdSchema,
    handler: async ({ actor, input }) => {
        const period = await closePayrollPeriod({ actor, periodId: input.periodId });
        return { periodId: period.id, status: period.status };
    },
});

export const getPeriodPayslipsAction = secureAction({
    permission: "payroll:manage",
    schema: listPeriodPayslipsSchema,
    handler: ({ actor, input }) => listPeriodPayslips({ actor, filter: input }),
});

export const getMyPayslipsAction = secureAction({
    permission: "payroll:view:self",
    schema: listMyPayslipsSchema,
    handler: ({ actor, input }) => listMyPayslips({ actor, filter: input }),
});

export const getMyPayslipAction = secureAction({
    permission: "payroll:view:self",
    schema: payslipIdSchema,
    handler: ({ actor, input }) => getMyPayslip({ actor, payslipId: input.payslipId }),
});

export const getPayslipAdminAction = secureAction({
    permission: ["payroll:manage", "payroll:view:all"],
    schema: payslipIdSchema,
    handler: ({ actor, input }) => getPayslipForAdmin({ actor, payslipId: input.payslipId }),
});

export const getPayrollSnapshotAction = secureAction({
    permission: "payroll:view:self",
    schema: z.object({}),
    handler: ({ actor }) => getPayrollSnapshot({ actor }),
});

export const publishPayslipAction = secureAction({
    permission: "payroll:publish",
    schema: payslipIdSchema,
    handler: async ({ actor, input }) => {
        const payslip = await publishPayslip({ actor, payslipId: input.payslipId });
        return { payslipId: payslip.id, status: payslip.status };
    },
});

export const unpublishPayslipAction = secureAction({
    permission: "payroll:publish",
    schema: payslipIdSchema,
    handler: async ({ actor, input }) => {
        const payslip = await unpublishPayslip({ actor, payslipId: input.payslipId });
        return { payslipId: payslip.id, status: payslip.status };
    },
});

/** Creates or updates a draft payslip; amounts generate a Geneza-format PDF. */
export const createPayslipAction = secureAction({
    permission: "payroll:manage",
    schema: upsertPayslipSchema,
    handler: async ({ actor, input }) => {
        const payslip = await upsertPayslip({ actor, input });
        return { payslipId: payslip.id, status: payslip.status, created: payslip.created };
    },
});
