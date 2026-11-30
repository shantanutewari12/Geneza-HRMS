import { NextResponse } from "next/server";
import { getDatabaseHealth } from "@/server/database/health-probe";

export const dynamic = "force-dynamic";

/** Liveness/readiness probe for deployment. Returns no environment or employee data. */
export async function GET() {
    const database = await getDatabaseHealth();
    const ok = database.status === "up";
    return NextResponse.json(
        { status: ok ? "ok" : "degraded", database: database.status },
        { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
}
