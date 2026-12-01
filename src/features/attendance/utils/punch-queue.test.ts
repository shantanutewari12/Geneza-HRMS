import { describe, expect, it, vi } from "vitest";
import {
    createMemoryPunchStore,
    enqueuePunch,
    flushPunchQueue,
    type QueuedPunch,
} from "@/features/attendance/utils/punch-queue";

const punch = (overrides: Partial<QueuedPunch> = {}): QueuedPunch => ({
    idempotencyKey: crypto.randomUUID(),
    kind: "IN",
    deviceTime: "2026-12-01T04:00:00.000Z",
    ...overrides,
});

describe("offline punch queue", () => {
    it("stores punches once per idempotency key", async () => {
        const store = createMemoryPunchStore();
        const item = punch();
        await enqueuePunch(store, item);
        await enqueuePunch(store, item);
        expect(await store.list()).toHaveLength(1);
    });

    it("sends punches oldest first and empties the queue", async () => {
        const store = createMemoryPunchStore();
        const out = punch({ kind: "OUT", deviceTime: "2026-12-01T12:00:00.000Z" });
        const inn = punch({ kind: "IN", deviceTime: "2026-12-01T04:00:00.000Z" });
        await enqueuePunch(store, out);
        await enqueuePunch(store, inn);

        const send = vi.fn().mockResolvedValue({ ok: true });
        const result = await flushPunchQueue(store, send);

        expect(send.mock.calls.map(([item]) => item.kind)).toEqual(["IN", "OUT"]);
        expect(result).toEqual({ sent: 2, dropped: [], remaining: 0 });
        expect(await store.list()).toHaveLength(0);
    });

    it("keeps everything and stops at the first retryable failure (still offline)", async () => {
        const store = createMemoryPunchStore();
        await enqueuePunch(store, punch({ deviceTime: "2026-12-01T04:00:00.000Z" }));
        await enqueuePunch(store, punch({ kind: "OUT", deviceTime: "2026-12-01T12:00:00.000Z" }));

        const send = vi.fn().mockResolvedValue({ ok: false, retryable: true, message: "offline" });
        const result = await flushPunchQueue(store, send);

        expect(send).toHaveBeenCalledTimes(1);
        expect(result).toMatchObject({ sent: 0, remaining: 2 });
    });

    it("drops a punch the server permanently rejects, reports why, and carries on", async () => {
        const store = createMemoryPunchStore();
        await enqueuePunch(store, punch({ deviceTime: "2026-12-01T04:00:00.000Z" }));
        await enqueuePunch(store, punch({ kind: "OUT", deviceTime: "2026-12-01T12:00:00.000Z" }));

        const send = vi
            .fn()
            .mockResolvedValueOnce({ ok: false, retryable: false, message: "You are already clocked in." })
            .mockResolvedValueOnce({ ok: true });
        const result = await flushPunchQueue(store, send);

        expect(result.sent).toBe(1);
        expect(result.dropped).toHaveLength(1);
        expect(result.dropped[0]?.message).toBe("You are already clocked in.");
        expect(result.remaining).toBe(0);
    });

    it("treats a sender that throws as a retryable network failure", async () => {
        const store = createMemoryPunchStore();
        await enqueuePunch(store, punch());
        const result = await flushPunchQueue(store, () => Promise.reject(new Error("network down")));
        expect(result).toMatchObject({ sent: 0, remaining: 1 });
    });

    it("does not run two flushes at once", async () => {
        const store = createMemoryPunchStore();
        await enqueuePunch(store, punch());
        let release: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => (release = resolve));
        const send = vi.fn(async () => {
            await gate;
            return { ok: true } as const;
        });

        const first = flushPunchQueue(store, send);
        const second = await flushPunchQueue(store, send);
        release();
        await first;

        expect(second).toMatchObject({ sent: 0 });
        expect(send).toHaveBeenCalledTimes(1);
    });
});
