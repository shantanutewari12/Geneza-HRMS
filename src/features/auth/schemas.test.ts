import { describe, expect, it } from "vitest";
import { changePasswordSchema, loginSchema, passwordSchema, updateUserRolesSchema } from "@/features/auth/schemas";

describe("passwordSchema", () => {
    it.each(["short", "12345"])("rejects passwords shorter than 6 characters: %s", (pw) => {
        expect(passwordSchema.safeParse(pw).success).toBe(false);
    });

    it("accepts simple 6+ character passwords", () => {
        expect(passwordSchema.safeParse("123456").success).toBe(true);
        expect(passwordSchema.safeParse("Correct-Horse-9").success).toBe(true);
    });

    it("rejects passwords over 72 bytes because bcrypt silently truncates them", () => {
        expect(passwordSchema.safeParse("123456" + "x".repeat(70)).success).toBe(false);
        expect(passwordSchema.safeParse("123456" + "x".repeat(60)).success).toBe(true);
    });
});

describe("loginSchema", () => {
    it("normalises the email to lowercase and trims it", () => {
        const parsed = loginSchema.parse({ email: "  Priya.Nair@Geneza.Test ", password: "x" });
        expect(parsed.email).toBe("priya.nair@geneza.test");
    });

    it("does not apply the strength policy to existing passwords at login", () => {
        expect(loginSchema.safeParse({ email: "a@b.co", password: "old" }).success).toBe(true);
    });

    it("rejects malformed emails and empty passwords", () => {
        expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
        expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    });
});

describe("changePasswordSchema", () => {
    const valid = {
        currentPassword: "Old-Password-1",
        newPassword: "New-Password-2",
        confirmPassword: "New-Password-2",
    };

    it("accepts a valid change", () => {
        expect(changePasswordSchema.safeParse(valid).success).toBe(true);
    });

    it("requires confirmation to match", () => {
        const result = changePasswordSchema.safeParse({ ...valid, confirmPassword: "Different-3" });
        expect(result.success).toBe(false);
    });

    it("requires the new password to differ from the current one", () => {
        const result = changePasswordSchema.safeParse({
            ...valid,
            newPassword: valid.currentPassword,
            confirmPassword: valid.currentPassword,
        });
        expect(result.success).toBe(false);
    });
});

describe("updateUserRolesSchema", () => {
    it("rejects unknown roles", () => {
        const result = updateUserRolesSchema.safeParse({ userId: crypto.randomUUID(), roles: ["ROOT"] });
        expect(result.success).toBe(false);
    });

    it("de-duplicates roles", () => {
        const parsed = updateUserRolesSchema.parse({ userId: crypto.randomUUID(), roles: ["HR", "HR", "EMPLOYEE"] });
        expect(parsed.roles).toEqual(["HR", "EMPLOYEE"]);
    });
});
