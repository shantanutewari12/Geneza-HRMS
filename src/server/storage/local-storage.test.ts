import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { createLocalStorage, resolveStoragePath } from "@/server/storage/local-storage";

describe("resolveStoragePath", () => {
    const root = path.resolve("/tmp/hrms-storage-test");

    it("resolves nested relative keys under the root", () => {
        const resolved = resolveStoragePath(root, "payslips/emp/period/file.pdf");
        expect(resolved).toBe(path.resolve(root, "payslips", "emp", "period", "file.pdf"));
    });

    it("rejects path traversal with ..", () => {
        expect(() => resolveStoragePath(root, "payslips/../../etc/passwd")).toThrow(AppError);
        expect(() => resolveStoragePath(root, "../secret.pdf")).toThrow(AppError);
        expect(() => resolveStoragePath(root, "a/./b")).toThrow(AppError);
    });

    it("rejects absolute and Windows-style keys", () => {
        expect(() => resolveStoragePath(root, "/etc/passwd")).toThrow(AppError);
        expect(() => resolveStoragePath(root, "C:\\Windows\\file.pdf")).toThrow(AppError);
        expect(() => resolveStoragePath(root, "folder\\file.pdf")).toThrow(AppError);
    });
});

describe("createLocalStorage", () => {
    let dir: string;

    afterEach(async () => {
        if (dir) await rm(dir, { recursive: true, force: true });
    });

    it("puts, gets, exists, and deletes files", async () => {
        dir = await mkdtemp(path.join(tmpdir(), "hrms-storage-"));
        const storage = createLocalStorage(dir);
        const key = "payslips/e1/p1/slip.pdf";
        const payload = Buffer.from("%PDF-1.4 tiny");

        expect(await storage.exists(key)).toBe(false);
        await storage.put(key, payload);
        expect(await storage.exists(key)).toBe(true);
        expect(await storage.get(key)).toEqual(payload);
        await storage.delete(key);
        expect(await storage.exists(key)).toBe(false);
    });

    it("does not allow reading outside the root via crafted keys", async () => {
        dir = await mkdtemp(path.join(tmpdir(), "hrms-storage-"));
        const outside = path.join(dir, "..", `leak-${Date.now()}.txt`);
        await writeFile(outside, "secret");
        const storage = createLocalStorage(dir);
        await expect(storage.get(`../${path.basename(outside)}`)).rejects.toBeInstanceOf(AppError);
        await rm(outside, { force: true });
    });
});
