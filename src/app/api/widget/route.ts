import { NextResponse } from "next/server";
import { getWorkspaceFromDb } from "@/lib/db";
import { buildWidgetSnapshot } from "@/lib/notification-engine";
import { createSamplePlannerState } from "@/lib/sample-data";
import { validateAndParseState } from "@/lib/storage";

export const dynamic = "force-dynamic";

function sanitizeWorkspaceId(raw: string | null): string {
  if (!raw) return "default";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 48) || "default";
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const workspaceId = sanitizeWorkspaceId(searchParams.get("workspaceId"));
    const tzParam = searchParams.get("tz");

    const dbRes = await getWorkspaceFromDb(workspaceId);
    let state = createSamplePlannerState();

    if (dbRes.exists && dbRes.data) {
      const parsed = validateAndParseState(JSON.stringify(dbRes.data));
      if (parsed.ok) {
        state = parsed.state;
      }
    }

    const snapshot = buildWidgetSnapshot(state, new Date(), tzParam);

    return NextResponse.json(snapshot, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (error) {
    console.error("GET /api/widget error:", error);
    return NextResponse.json(
      { error: "Không thể tải dữ liệu tiện ích." },
      { status: 500 }
    );
  }
}
