"use server";

import { listUsersSchema, setUserActiveSchema, updateUserRolesSchema } from "@/features/auth/schemas";
import { getTotalPages, normalizePagination, type Paginated } from "@/lib/pagination";
import { listUsers } from "@/server/database/data-store/users";
import { secureAction } from "@/server/actions/secure";
import { setUserActive, updateUserRoles } from "@/server/services/user-admin";

export const getUsersAction = secureAction({
    permission: "user:manage",
    schema: listUsersSchema,
    handler: async ({ input }) => {
        const { page, pageSize, offset } = normalizePagination(input);
        const { items, total } = await listUsers({ offset, limit: pageSize, search: input.search });
        return { items, total, page, pageSize, totalPages: getTotalPages(total, pageSize) } satisfies Paginated<
            (typeof items)[number]
        >;
    },
});

export const updateUserRolesAction = secureAction({
    permission: "role:manage",
    schema: updateUserRolesSchema,
    handler: ({ actor, input }) =>
        updateUserRoles({ actorUserId: actor.userId, userId: input.userId, roles: input.roles }),
});

export const setUserActiveAction = secureAction({
    permission: "user:manage",
    schema: setUserActiveSchema,
    handler: async ({ actor, input }) => {
        await setUserActive({ actorUserId: actor.userId, userId: input.userId, isActive: input.isActive });
        return null;
    },
});
