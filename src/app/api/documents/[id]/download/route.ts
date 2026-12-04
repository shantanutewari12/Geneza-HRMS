import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { getCurrentActor } from "@/server/access-control/current-actor";
import { downloadDocument } from "@/server/services/documents";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** Authenticated employee document download. Never served from public/static storage. */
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
        const { id } = await context.params;
        const { buffer, fileName, contentType } = await downloadDocument({ actor, documentId: id });
        const safeName = fileName.replace(/"/g, "");
        return new NextResponse(new Uint8Array(buffer), {
            status: 200,
            headers: {
                "Content-Type": contentType,
                "Content-Disposition": `attachment; filename="${safeName}"`,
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
        console.error("Document download failed:", error instanceof Error ? error.name : typeof error);
        return NextResponse.json(
            { error: "Something went wrong." },
            { status: 500, headers: { "Cache-Control": "no-store" } },
        );
    }
}
