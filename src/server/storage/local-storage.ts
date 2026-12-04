import "server-only";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { AppError } from "@/lib/errors";

/** Matches `STORAGE_DIR` default in env schema without requiring full server env at import time. */
function defaultStorageRoot() {
    const fromEnv = process.env.STORAGE_DIR?.trim();
    return fromEnv && fromEnv.length > 0 ? fromEnv : "./storage";
}

/**
 * Resolves a storage key to an absolute path under `rootDir`.
 * Rejects absolute paths, Windows drive letters, backslashes, and any `..` segment.
 */
export function resolveStoragePath(rootDir: string, key: string): string {
    if (!key || typeof key !== "string") {
        throw new AppError("VALIDATION", "Storage key is required.");
    }
    if (key.includes("\0")) {
        throw new AppError("VALIDATION", "Storage key is invalid.");
    }
    if (path.isAbsolute(key) || /^[a-zA-Z]:/.test(key) || key.includes("\\")) {
        throw new AppError("VALIDATION", "Storage key must be a relative POSIX path.");
    }
    const segments = key.split("/").filter((segment) => segment.length > 0);
    if (segments.length === 0) {
        throw new AppError("VALIDATION", "Storage key is invalid.");
    }
    if (segments.some((segment) => segment === "." || segment === "..")) {
        throw new AppError("VALIDATION", "Storage key must not contain path traversal.");
    }

    const root = path.resolve(rootDir);
    const resolved = path.resolve(root, ...segments);
    const relative = path.relative(root, resolved);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
        throw new AppError("VALIDATION", "Storage key escapes the storage root.");
    }
    return resolved;
}

export type LocalStorage = {
    put: (key: string, data: Buffer | Uint8Array) => Promise<void>;
    get: (key: string) => Promise<Buffer>;
    delete: (key: string) => Promise<void>;
    exists: (key: string) => Promise<boolean>;
};

export function createLocalStorage(rootDir: string = defaultStorageRoot()): LocalStorage {
    const put = async (key: string, data: Buffer | Uint8Array) => {
        const filePath = resolveStoragePath(rootDir, key);
        await mkdir(path.dirname(filePath), { recursive: true });
        await writeFile(filePath, data);
    };

    const get = async (key: string) => {
        const filePath = resolveStoragePath(rootDir, key);
        try {
            return await readFile(filePath);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") {
                throw new AppError("NOT_FOUND", "The file was not found.");
            }
            throw error;
        }
    };

    const deleteFile = async (key: string) => {
        const filePath = resolveStoragePath(rootDir, key);
        try {
            await rm(filePath, { force: true });
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
            throw error;
        }
    };

    const exists = async (key: string) => {
        const filePath = resolveStoragePath(rootDir, key);
        try {
            const info = await stat(filePath);
            return info.isFile();
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
            throw error;
        }
    };

    return { put, get, delete: deleteFile, exists };
}

let appStorage: LocalStorage | null = null;

/** App-wide private file storage under STORAGE_DIR. Never expose this directory publicly. */
export function getLocalStorage(): LocalStorage {
    if (!appStorage) appStorage = createLocalStorage();
    return appStorage;
}

/** Test helper: replace or clear the cached storage instance. */
export function setLocalStorageForTests(storage: LocalStorage | null) {
    appStorage = storage;
}
