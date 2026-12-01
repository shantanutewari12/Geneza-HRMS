import { describe, expect, it } from "vitest";
import { createDepartmentSchema, createDesignationSchema } from "@/features/organization/schemas";

describe("organisation schemas", () => {
    it("normalises department codes to uppercase and blank descriptions to null", () => {
        const parsed = createDepartmentSchema.parse({ name: " Engineering ", code: " eng ", description: "" });
        expect(parsed).toMatchObject({ name: "Engineering", code: "ENG", description: null, headEmployeeId: null });
    });

    it.each(["E", "toolongcode1", "EN G", "ENG!"])("rejects the department code %j", (code) => {
        expect(createDepartmentSchema.safeParse({ name: "Engineering", code }).success).toBe(false);
    });

    it("requires a sensible designation name", () => {
        expect(createDesignationSchema.safeParse({ name: "QA Engineer" }).success).toBe(true);
        expect(createDesignationSchema.safeParse({ name: " " }).success).toBe(false);
    });
});
