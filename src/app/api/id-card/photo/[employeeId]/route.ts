import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { getCurrentActor } from "@/server/access-control/current-actor";
import { getEmployeePhoto } from "@/server/services/id-card";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ employeeId: string }> };

/** Authenticated employee photo. Never a public static URL. */
export async function GET(_request: Request, context: RouteContext) {
    const actor = await getCurrentActor();
    if (!actor) {
        return NextResponse.json(
            { error: "Unauthenticated" },
            { status: 401, headers: { "Cache-Control": "no-store" } },
        );
    }
    if (actor.mustChangePassword) {
        return NextResponse.json(
            { error: "Password change required" },
            { status: 403, headers: { "Cache-Control": "no-store" } },
        );
    }

    try {
        const { employeeId } = await context.params;
        const { buffer, contentType } = await getEmployeePhoto({ actor, employeeId });
        return new NextResponse(new Uint8Array(buffer), {
            status: 200,
            headers: {
                "Content-Type": contentType,
                "Content-Length": String(buffer.byteLength),
                "Cache-Control": "no-store, private",
                "X-Content-Type-Options": "nosniff",
            },
        });
    } catch (error) {
        if (error instanceof AppError) {
            const status =
                error.code === "FORBIDDEN"
                    ? 403
                    : error.code === "NOT_FOUND"
                      ? 404
                      : error.code === "UNAUTHENTICATED"
                        ? 401
                        : 400;
            return NextResponse.json({ error: error.message }, { status, headers: { "Cache-Control": "no-store" } });
        }
        console.error("Photo fetch failed:", error instanceof Error ? error.name : typeof error);
        return NextResponse.json(
            { error: "Something went wrong." },
            { status: 500, headers: { "Cache-Control": "no-store" } },
        );
    }
}
