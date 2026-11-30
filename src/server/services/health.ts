export type DatabaseHealth = { status: "up"; latencyMs: number } | { status: "down" };

type HealthOptions = { timeoutMs?: number };

/**
 * Runs a cheap probe against the database. The probe is injected so this stays unit-testable.
 * Errors are intentionally discarded: driver messages can contain connection strings or credentials.
 */
export async function checkDatabaseHealth(
    probe: () => Promise<unknown>,
    { timeoutMs = 3000 }: HealthOptions = {},
): Promise<DatabaseHealth> {
    const startedAt = performance.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
        });
        await Promise.race([probe(), timeout]);
        return { status: "up", latencyMs: Math.round(performance.now() - startedAt) };
    } catch {
        return { status: "down" };
    } finally {
        clearTimeout(timer);
    }
}
