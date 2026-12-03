import type { PunchKind } from "@/features/attendance/constants";
import type { PunchLocation } from "@/features/attendance/schemas";

/** A punch recorded on the device while offline. The idempotency key makes re-sending it safe. */
export type QueuedPunch = {
    idempotencyKey: string;
    kind: PunchKind;
    /** ISO timestamp from the device clock at the moment of the tap. */
    deviceTime: string;
    /** Where the device was at the tap. Missing on punches queued by older versions of the app. */
    location?: PunchLocation;
};

export interface PunchQueueStore {
    list(): Promise<QueuedPunch[]>;
    add(punch: QueuedPunch): Promise<void>;
    remove(idempotencyKey: string): Promise<void>;
}

/** `retryable` failures (offline, signed out, server error) keep the punch queued; the rest drop it. */
export type SendResult = { ok: true } | { ok: false; retryable: boolean; message: string };
export type PunchSender = (punch: QueuedPunch) => Promise<SendResult>;

export type FlushResult = {
    sent: number;
    dropped: { punch: QueuedPunch; message: string }[];
    remaining: number;
};

export function createMemoryPunchStore(): PunchQueueStore {
    const items = new Map<string, QueuedPunch>();
    return {
        list: async () => [...items.values()],
        add: async (punch) => void items.set(punch.idempotencyKey, punch),
        remove: async (key) => void items.delete(key),
    };
}

export async function enqueuePunch(store: PunchQueueStore, punch: QueuedPunch): Promise<void> {
    const existing = await store.list();
    if (existing.some((item) => item.idempotencyKey === punch.idempotencyKey)) return;
    await store.add(punch);
}

// Browser tabs share one IndexedDB, but each tab has its own module state; this stops one tab flushing twice at once.
let flushing = false;

/**
 * Sends queued punches oldest first. Stops at the first retryable failure so punches are never sent out of order.
 */
export async function flushPunchQueue(store: PunchQueueStore, send: PunchSender): Promise<FlushResult> {
    if (flushing) return { sent: 0, dropped: [], remaining: (await store.list()).length };
    flushing = true;
    try {
        const queue = (await store.list()).sort((a, b) => a.deviceTime.localeCompare(b.deviceTime));
        let sent = 0;
        const dropped: FlushResult["dropped"] = [];

        for (const punch of queue) {
            let result: SendResult;
            try {
                result = await send(punch);
            } catch {
                result = { ok: false, retryable: true, message: "Network unavailable." };
            }
            if (result.ok) {
                await store.remove(punch.idempotencyKey);
                sent += 1;
            } else if (result.retryable) {
                break;
            } else {
                await store.remove(punch.idempotencyKey);
                dropped.push({ punch, message: result.message });
            }
        }
        return { sent, dropped, remaining: (await store.list()).length };
    } finally {
        flushing = false;
    }
}
