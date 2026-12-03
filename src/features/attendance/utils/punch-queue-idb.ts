import type { PunchQueueStore, QueuedPunch } from "@/features/attendance/utils/punch-queue";

const DB_NAME = "geneza-hrms";
const STORE = "punch-queue";

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
            request.result.createObjectStore(STORE, { keyPath: "idempotencyKey" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("IndexedDB unavailable"));
    });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const database = await openDatabase();
    try {
        return await new Promise<T>((resolve, reject) => {
            const request = action(database.transaction(STORE, mode).objectStore(STORE));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
        });
    } finally {
        database.close();
    }
}

/**
 * Browser queue for punches taken offline. Only the punch kind, device time, idempotency key and the location fix
 * taken at the tap are stored, and each entry is deleted as soon as the server has accepted or refused it.
 */
export function createIndexedDbPunchStore(): PunchQueueStore {
    return {
        list: () => run<QueuedPunch[]>("readonly", (store) => store.getAll()),
        add: async (punch) => void (await run("readwrite", (store) => store.put(punch))),
        remove: async (key) => void (await run("readwrite", (store) => store.delete(key))),
    };
}
