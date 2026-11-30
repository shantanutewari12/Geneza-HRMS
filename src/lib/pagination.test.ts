import { describe, expect, it } from "vitest";
import { buildPageList, getTotalPages, normalizePagination } from "@/lib/pagination";

describe("normalizePagination", () => {
    it("falls back to defaults", () => {
        expect(normalizePagination({})).toEqual({ page: 1, pageSize: 10, offset: 0 });
    });

    it("clamps bad input instead of trusting the client", () => {
        expect(normalizePagination({ page: -5, pageSize: 100000 })).toEqual({ page: 1, pageSize: 100, offset: 0 });
        expect(normalizePagination({ page: Number.NaN, pageSize: 0 })).toEqual({ page: 1, pageSize: 10, offset: 0 });
    });

    it("computes the offset", () => {
        expect(normalizePagination({ page: 3, pageSize: 20 }).offset).toBe(40);
    });
});

describe("getTotalPages", () => {
    it("is at least 1 even for empty result sets", () => {
        expect(getTotalPages(0, 10)).toBe(1);
        expect(getTotalPages(21, 10)).toBe(3);
    });
});

describe("buildPageList", () => {
    it("lists every page when there are few", () => {
        expect(buildPageList(2, 4)).toEqual([1, 2, 3, 4]);
    });

    it("collapses distant pages into ellipses", () => {
        expect(buildPageList(1, 10)).toEqual([1, 2, 3, "ellipsis", 10]);
        expect(buildPageList(5, 10)).toEqual([1, "ellipsis", 4, 5, 6, "ellipsis", 10]);
        expect(buildPageList(10, 10)).toEqual([1, "ellipsis", 8, 9, 10]);
    });
});
