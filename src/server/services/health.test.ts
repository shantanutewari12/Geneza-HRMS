import { describe, expect, it, vi } from "vitest";
import { checkDatabaseHealth } from "@/server/services/health";

describe("checkDatabaseHealth", () => {
    it("reports up with a latency when the probe succeeds", async () => {
        const probe = vi.fn().mockResolvedValue(undefined);
        const result = await checkDatabaseHealth(probe);
        expect(result.status).toBe("up");
        expect(result).toHaveProperty("latencyMs");
    });

    it("reports down without leaking connection details when the probe fails", async () => {
        const probe = vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED postgres://hrms:s3cret@db:5432/hrms"));
        const result = await checkDatabaseHealth(probe);
        expect(result.status).toBe("down");
        expect(JSON.stringify(result)).not.toContain("s3cret");
    });

    it("reports down instead of hanging when the probe never settles", async () => {
        const probe = vi.fn().mockReturnValue(new Promise(() => {}));
        const result = await checkDatabaseHealth(probe, { timeoutMs: 20 });
        expect(result.status).toBe("down");
    });
});
