"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { PunchKind } from "@/features/attendance/constants";
import { useLocationAccess } from "@/features/attendance/hooks/use-location-access";
import { createIndexedDbPunchStore } from "@/features/attendance/utils/punch-queue-idb";
import {
    enqueuePunch,
    flushPunchQueue,
    type QueuedPunch,
    type SendResult,
} from "@/features/attendance/utils/punch-queue";
import { playPunchSound } from "@/features/attendance/utils/punch-sound";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { queryKeys } from "@/lib/react-query/query-keys";
import { punchAction } from "@/server/actions/attendance-actions";

/** Failures that say nothing about the punch itself: keep it queued and try again later. */
const RETRYABLE_CODES = new Set(["UNAUTHENTICATED", "PASSWORD_CHANGE_REQUIRED", "RATE_LIMITED", "INTERNAL"]);

async function sendQueuedPunch(punch: QueuedPunch): Promise<SendResult> {
    const result = await punchAction({
        kind: punch.kind,
        idempotencyKey: punch.idempotencyKey,
        deviceTime: punch.deviceTime,
        source: "OFFLINE_SYNC",
        location: punch.location,
    });
    if (result.ok) return { ok: true };
    return { ok: false, retryable: RETRYABLE_CODES.has(result.error.code), message: result.error.message };
}

const store = typeof indexedDB === "undefined" ? null : createIndexedDbPunchStore();

/**
 * Clock in / out from the browser, with an offline safety net: a punch that cannot reach the server is kept on this
 * device (IndexedDB) with its own idempotency key and sent automatically when the connection returns.
 */
export function usePunch() {
    const queryClient = useQueryClient();
    const online = useOnlineStatus();
    const [queued, setQueued] = useState<QueuedPunch[]>([]);
    const [pending, setPending] = useState(false);
    /** "locating" while waiting for the device position, "saving" while the punch is sent. */
    const [stage, setStage] = useState<"idle" | "locating" | "saving">("idle");
    const locationAccess = useLocationAccess();
    const { locateForPunch } = locationAccess;
    /** Saved punches the server refused. Shown until dismissed so a dropped punch is never lost silently. */
    const [rejected, setRejected] = useState<{ kind: PunchKind; deviceTime: string; message: string }[]>([]);
    const busy = useRef(false);

    const refreshQueue = useCallback(async () => {
        try {
            setQueued((await store?.list()) ?? []);
        } catch {
            setQueued([]);
        }
    }, []);

    const refreshAttendance = useCallback(
        () => void queryClient.invalidateQueries({ queryKey: queryKeys.attendance.all() }),
        [queryClient],
    );

    const flush = useCallback(async () => {
        if (!store) return;
        const result = await flushPunchQueue(store, sendQueuedPunch);
        if (result.sent > 0) {
            toast.success(result.sent === 1 ? "Offline punch synced" : `${result.sent} offline punches synced`);
            refreshAttendance();
        }
        if (result.dropped.length > 0) {
            setRejected((current) => [
                ...current,
                ...result.dropped.map(({ punch, message }) => ({
                    kind: punch.kind,
                    deviceTime: punch.deviceTime,
                    message,
                })),
            ]);
            for (const { message } of result.dropped) {
                toast.error(`A saved punch was not accepted: ${message}`, { duration: 10_000 });
            }
        }
        await refreshQueue();
    }, [refreshAttendance, refreshQueue]);

    // Load what is waiting, and send it whenever we are (back) online.
    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const waiting = await store?.list().catch(() => []);
            if (!cancelled) setQueued(waiting ?? []);
            if (online) await flush();
        })();
        return () => {
            cancelled = true;
        };
    }, [online, flush]);
    const submit = useCallback(
        async (kind: PunchKind) => {
            if (busy.current) return;
            busy.current = true;
            setPending(true);
            setStage("locating");
            // A failed or refused lookup never blocks the punch: it is recorded and flagged for HR instead.
            const location = await locateForPunch();
            setStage("saving");
            // One key per tap: a retry or a double submit can never record the punch twice.
            const punch: QueuedPunch = {
                idempotencyKey: crypto.randomUUID(),
                kind,
                deviceTime: new Date().toISOString(),
                location,
            };

            const saveOffline = async () => {
                if (!store) {
                    toast.error("You are offline and this browser cannot save the punch. Try again when connected.");
                    return;
                }
                await enqueuePunch(store, punch);
                playPunchSound(kind);
                toast.warning("No connection. Your punch is saved on this device and will sync automatically.");
            };

            try {
                if (!navigator.onLine) {
                    await saveOffline();
                } else {
                    try {
                        const result = await punchAction({ ...punch, source: "WEB" });
                        if (result.ok) {
                            playPunchSound(kind);
                            toast.success(kind === "IN" ? "Clocked in" : "Clocked out");
                            refreshAttendance();
                        } else {
                            toast.error(result.error.message);
                        }
                    } catch {
                        // The request never completed (network dropped): keep the punch for later.
                        await saveOffline();
                    }
                }
            } finally {
                busy.current = false;
                setPending(false);
                setStage("idle");
                await refreshQueue();
            }
        },
        [locateForPunch, refreshAttendance, refreshQueue],
    );

    const dismissRejected = useCallback(() => setRejected([]), []);

    return { queued, pending, stage, online, submit, flush, rejected, dismissRejected, location: locationAccess };
}
