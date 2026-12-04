import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const ORIGIN = "https://hrms.test";
const swSource = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");

type FakeRequest = { url: string; method: string; mode: string };
type Listener = (event: Record<string, unknown>) => void;

const keyOf = (input: string | FakeRequest) => (typeof input === "string" ? input : input.url);

/** Runs public/sw.js inside a minimal simulated ServiceWorkerGlobalScope. */
function loadServiceWorker(fetchImpl: (request: FakeRequest) => Promise<Response>) {
    const listeners: Record<string, Listener> = {};
    const stores = new Map<string, Map<string, Response>>();
    const fetchMock = vi.fn(fetchImpl);

    const getStore = (name: string) => {
        if (!stores.has(name)) stores.set(name, new Map());
        return stores.get(name)!;
    };

    const caches = {
        open: async (name: string) => {
            const store = getStore(name);
            return {
                put: async (request: string | FakeRequest, response: Response) =>
                    void store.set(keyOf(request), response),
                match: async (request: string | FakeRequest) => store.get(keyOf(request))?.clone(),
                addAll: async (urls: string[]) => {
                    for (const url of urls) store.set(new URL(url, ORIGIN).href, new Response("precached"));
                },
            };
        },
        match: async (request: string | FakeRequest) => {
            for (const store of stores.values()) {
                const hit = store.get(keyOf(request)) ?? store.get(new URL(keyOf(request), ORIGIN).href);
                if (hit) return hit.clone();
            }
            return undefined;
        },
        keys: async () => [...stores.keys()],
        delete: async (name: string) => stores.delete(name),
    };

    const self = {
        addEventListener: (type: string, listener: Listener) => void (listeners[type] = listener),
        skipWaiting: vi.fn(),
        clients: { claim: vi.fn() },
        location: { origin: ORIGIN },
    };

    runInNewContext(swSource, { self, caches, fetch: fetchMock, URL, Response, Promise, console });

    async function dispatch(type: "install" | "activate") {
        const waits: Promise<unknown>[] = [];
        listeners[type]?.({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
        await Promise.all(waits);
    }

    /** Returns the response the SW produced, or undefined when it chose not to intercept. */
    async function request(partial: Partial<FakeRequest> & { url: string }) {
        const fakeRequest: FakeRequest = {
            method: "GET",
            mode: "cors",
            ...partial,
            url: new URL(partial.url, ORIGIN).href,
        };
        let responded: Promise<Response> | undefined;
        listeners.fetch?.({ request: fakeRequest, respondWith: (promise: Promise<Response>) => (responded = promise) });
        return responded ? await responded : undefined;
    }

    return { dispatch, request, stores, fetchMock, self };
}

const networkDown = () => Promise.reject(new TypeError("Failed to fetch"));
const networkOk = () => Promise.resolve(new Response("<html>private employee data</html>"));

describe("service worker", () => {
    it("precaches the offline fallback page on install", async () => {
        const sw = loadServiceWorker(networkOk);
        await sw.dispatch("install");
        const cached = [...sw.stores.values()].flatMap((store) => [...store.keys()]);
        expect(cached).toContain(`${ORIGIN}/offline.html`);
    });

    it("serves the offline page when a navigation fails", async () => {
        const sw = loadServiceWorker(networkDown);
        await sw.dispatch("install");
        const response = await sw.request({ url: "/dashboard", mode: "navigate" });
        expect(await response?.text()).toBe("precached");
    });

    it("never stores authenticated HTML navigations in any cache", async () => {
        const sw = loadServiceWorker(networkOk);
        await sw.dispatch("install");
        const response = await sw.request({ url: "/payroll/payslips", mode: "navigate" });
        expect(await response?.text()).toContain("private employee data");
        const cached = [...sw.stores.values()].flatMap((store) => [...store.keys()]);
        expect(cached.some((key) => key.includes("payslips"))).toBe(false);
    });

    it.each([
        "/api/payslips/123",
        "/api/payroll/payslips/abc/download",
        "/api/documents/abc/download",
        "/api/id-card/photo/xyz",
        "/api/auth/session",
        "/api/health",
        "/documents/abc/download",
        "/payroll/payslips?_rsc=1",
    ])("does not intercept dynamic or private route %s", async (url) => {
        const sw = loadServiceWorker(networkOk);
        await sw.dispatch("install");
        expect(await sw.request({ url })).toBeUndefined();
    });

    it("never stores private API or document responses in any cache", async () => {
        const sw = loadServiceWorker(() => Promise.resolve(new Response("secret-bytes")));
        await sw.dispatch("install");
        for (const url of ["/api/payroll/payslips/1/download", "/api/documents/2/download", "/api/auth/session"]) {
            expect(await sw.request({ url })).toBeUndefined();
        }
        const cached = [...sw.stores.values()].flatMap((store) => [...store.keys()]);
        expect(cached.some((key) => /payslip|document|auth\/session/i.test(key))).toBe(false);
    });

    it("does not intercept non-GET requests (server actions, punches)", async () => {
        const sw = loadServiceWorker(networkOk);
        await sw.dispatch("install");
        expect(await sw.request({ url: "/_next/static/chunk.js", method: "POST" })).toBeUndefined();
    });

    it("does not intercept cross-origin requests", async () => {
        const sw = loadServiceWorker(networkOk);
        await sw.dispatch("install");
        expect(await sw.request({ url: "https://cdn.example.com/_next/static/x.js" })).toBeUndefined();
    });

    it("caches immutable static assets and then serves them from cache", async () => {
        const sw = loadServiceWorker(() => Promise.resolve(new Response("console.log(1)")));
        await sw.dispatch("install");
        await sw.request({ url: "/_next/static/chunks/app.js" });
        await sw.request({ url: "/_next/static/chunks/app.js" });
        expect(sw.fetchMock).toHaveBeenCalledTimes(1);
    });

    it("removes caches from older versions on activate", async () => {
        const sw = loadServiceWorker(networkOk);
        sw.stores.set("geneza-hrms-static-v0-old", new Map());
        await sw.dispatch("install");
        await sw.dispatch("activate");
        expect([...sw.stores.keys()].some((name) => name.endsWith("v0-old"))).toBe(false);
        expect(sw.self.clients.claim).toHaveBeenCalled();
    });
});
