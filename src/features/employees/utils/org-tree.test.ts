import { describe, expect, it } from "vitest";
import { buildOrgTree } from "@/features/employees/utils/org-tree";

const node = (id: string, managerId: string | null) => ({ id, managerId });

describe("buildOrgTree", () => {
    it("nests people under their manager", () => {
        const tree = buildOrgTree([node("cto", null), node("mgr", "cto"), node("lead", "mgr"), node("dev", "lead")]);
        expect(tree).toHaveLength(1);
        expect(tree[0]?.reports[0]?.reports[0]?.reports[0]?.id).toBe("dev");
    });

    it("supports several roots and several reports", () => {
        const tree = buildOrgTree([node("a", null), node("b", null), node("c", "a"), node("d", "a")]);
        expect(tree.map((root) => root.id)).toEqual(["a", "b"]);
        expect(tree[0]?.reports.map((report) => report.id)).toEqual(["c", "d"]);
    });

    it("promotes people whose manager is not in the list (e.g. an exited manager) to roots", () => {
        const tree = buildOrgTree([node("orphan", "gone"), node("boss", null)]);
        expect(tree.map((root) => root.id).sort()).toEqual(["boss", "orphan"]);
    });

    it("never loses or duplicates anyone when the data contains a reporting loop", () => {
        const tree = buildOrgTree([node("a", "b"), node("b", "a"), node("self", "self")]);
        const flat: string[] = [];
        const walk = (nodes: typeof tree) => nodes.forEach((entry) => (flat.push(entry.id), walk(entry.reports)));
        walk(tree);
        expect(flat.sort()).toEqual(["a", "b", "self"]);
    });

    it("keeps extra fields and does not mutate the input", () => {
        const input = [{ id: "a", managerId: null, name: "Ana" }];
        const tree = buildOrgTree(input);
        expect(tree[0]?.name).toBe("Ana");
        expect(input[0]).not.toHaveProperty("reports");
    });
});
