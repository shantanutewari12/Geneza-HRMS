import "server-only";
import { BASE_ROLE, type UserRole } from "@/features/auth/constants";
import { passwordSchema } from "@/features/auth/schemas";
import { emailSchema } from "@/features/auth/schemas";
import { AppError, ConflictError, ForbiddenError, NotFoundError, RateLimitedError } from "@/lib/errors";
import { createRateLimiter } from "@/lib/rate-limit";
import { db, type Transaction } from "@/server/database/client";
import { writeAuditLog } from "@/server/database/data-store/audit-logs";
import {
    countActiveUsersWithRole,
    createUser,
    findUserByEmail,
    findUserByIdForUpdate,
    replaceUserRoles,
    setUserActiveState,
    setUserPassword,
} from "@/server/database/data-store/users";
import { hashPassword, verifyPassword } from "@/server/services/password";

/** EMPLOYEE is the base role every account holds; it can never be revoked. */
const withBaseRole = (roles: readonly UserRole[]): UserRole[] => [...new Set<UserRole>([BASE_ROLE, ...roles])];

type CreateUserAccountInput = {
    email: string;
    name: string;
    password: string;
    roles: readonly UserRole[];
    actorUserId: string | null;
    mustChangePassword?: boolean;
};

/** Pass `executor` to create the account inside a caller's transaction (e.g. together with an employee record). */
export async function createUserAccount(input: CreateUserAccountInput, executor?: Transaction) {
    const email = emailSchema.parse(input.email);
    const password = passwordSchema.parse(input.password);
    const passwordHash = await hashPassword(password);
    const roles = withBaseRole(input.roles);

    const run = async (tx: Transaction) => {
        if (await findUserByEmail(email, tx)) throw new ConflictError("A user with this email already exists.");

        const user = await createUser(
            { email, name: input.name.trim(), passwordHash, mustChangePassword: input.mustChangePassword ?? false },
            tx,
        );
        await replaceUserRoles(user.id, roles, input.actorUserId, tx);
        await writeAuditLog(
            {
                actorUserId: input.actorUserId,
                action: "USER_CREATED",
                entityType: "user",
                entityId: user.id,
                after: {
                    email: user.email,
                    name: user.name,
                    roles: [...roles].sort(),
                    mustChangePassword: user.mustChangePassword,
                },
            },
            tx,
        );
        return user;
    };
    return executor ? run(executor) : db.transaction(run);
}

async function assertNotLastActiveSuperAdmin(userId: string, tx: Transaction, message: string) {
    if ((await countActiveUsersWithRole("SUPER_ADMIN", userId, tx)) === 0) throw new ForbiddenError(message);
}

type UpdateUserRolesInput = { actorUserId: string; userId: string; roles: readonly UserRole[] };

/** Returns the user's resulting roles. */
export async function updateUserRoles({ actorUserId, userId, roles }: UpdateUserRolesInput): Promise<UserRole[]> {
    const wanted = withBaseRole(roles);

    return db.transaction(async (tx) => {
        const target = await findUserByIdForUpdate(userId, tx);
        if (!target) throw new NotFoundError("User not found.");

        const losesSuperAdmin = target.roles.includes("SUPER_ADMIN") && !wanted.includes("SUPER_ADMIN");
        if (losesSuperAdmin) {
            if (target.id === actorUserId) throw new ForbiddenError("You cannot remove your own super admin role.");
            await assertNotLastActiveSuperAdmin(target.id, tx, "At least one active super admin must remain.");
        }

        const { before, after } = await replaceUserRoles(userId, wanted, actorUserId, tx);
        const changed = before.length !== after.length || before.some((role) => !after.includes(role));
        if (changed) {
            await writeAuditLog(
                {
                    actorUserId,
                    action: "ROLES_UPDATED",
                    entityType: "user",
                    entityId: userId,
                    before: { roles: before },
                    after: { roles: after },
                },
                tx,
            );
        }
        return after;
    });
}

type SetUserActiveInput = { actorUserId: string; userId: string; isActive: boolean };

export async function setUserActive({ actorUserId, userId, isActive }: SetUserActiveInput) {
    await db.transaction(async (tx) => {
        const target = await findUserByIdForUpdate(userId, tx);
        if (!target) throw new NotFoundError("User not found.");
        if (target.isActive === isActive) return;

        if (!isActive) {
            if (target.id === actorUserId) throw new ForbiddenError("You cannot deactivate your own account.");
            if (target.roles.includes("SUPER_ADMIN")) {
                await assertNotLastActiveSuperAdmin(target.id, tx, "At least one active super admin must remain.");
            }
        }

        await setUserActiveState(userId, isActive, tx);
        await writeAuditLog(
            {
                actorUserId,
                action: isActive ? "USER_REACTIVATED" : "USER_DEACTIVATED",
                entityType: "user",
                entityId: userId,
                before: { isActive: target.isActive },
                after: { isActive },
            },
            tx,
        );
    });
}

// Guards the current-password check against online guessing from a hijacked session.
const passwordChangeLimiter = createRateLimiter({ limit: 5, windowMs: 15 * 60_000 });

type ChangeOwnPasswordInput = { userId: string; currentPassword: string; newPassword: string };

export async function changeOwnPassword({ userId, currentPassword, newPassword }: ChangeOwnPasswordInput) {
    const validNewPassword = passwordSchema.parse(newPassword);
    if (!passwordChangeLimiter.check(userId).allowed) throw new RateLimitedError();

    const newHash = await hashPassword(validNewPassword);
    await db.transaction(async (tx) => {
        const user = await findUserByIdForUpdate(userId, tx);
        if (!user) throw new NotFoundError("User not found.");
        if (!(await verifyPassword(currentPassword, user.passwordHash))) {
            throw new AppError("VALIDATION", "Current password is incorrect.");
        }

        await setUserPassword(userId, newHash, tx);
        await writeAuditLog(
            {
                actorUserId: userId,
                action: "PASSWORD_CHANGED",
                entityType: "user",
                entityId: userId,
                after: { mustChangePassword: false },
            },
            tx,
        );
    });
    passwordChangeLimiter.reset(userId);
}
