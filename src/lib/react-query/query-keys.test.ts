import { describe, expect, it } from "vitest";
import { createQueryKeys, queryKeys } from "@/lib/react-query/query-keys";

describe("createQueryKeys", () => {
    const keys = createQueryKeys("employees");

    it("all() is the root of every key so a single invalidation covers the feature", () => {
        expect(keys.all()).toEqual(["employees"]);
    });

    it("withFilter() nests the filter under the list scope", () => {
        expect(keys.withFilter({ page: 2 })).toEqual(["employees", "list", { page: 2 }]);
    });

    it("detail() nests the id under the detail scope", () => {
        expect(keys.detail("abc")).toEqual(["employees", "detail", "abc"]);
    });

    it("keys derived from all() share its prefix", () => {
        const [root] = keys.detail("1");
        expect(root).toBe(keys.all()[0]);
    });
});

describe("queryKeys registry", () => {
    it("exposes a key factory per feature", () => {
        expect(queryKeys.employees.all()).toEqual(["employees"]);
        expect(queryKeys.attendance.all()).toEqual(["attendance"]);
        expect(queryKeys.leaves.all()).toEqual(["leaves"]);
        expect(queryKeys.announcements.all()).toEqual(["announcements"]);
        expect(queryKeys.idCard.all()).toEqual(["id-card"]);
        expect(queryKeys.documents.all()).toEqual(["documents"]);
        expect(queryKeys.profileRequests.all()).toEqual(["profile-requests"]);
        expect(queryKeys.calendar.all()).toEqual(["calendar"]);
    });
});
