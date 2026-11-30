import { NextResponse } from "next/server";
import { getWorkspaceFromDb } from "@/lib/db";
import { generatePlannerIcs } from "@/lib/ics-generator";
import { createSamplePlannerState } from "@/lib/sample-data";
import { validateAndParseState } from "@/lib/storage";
import type { EventCategory } from "@/types/schedule";

export const dynamic = "force-dynamic";

function sanitizeWorkspaceId(raw: string | null): string {
  if (!raw) return "default";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 48) || "default";
}

function parseCategory(raw: string | null): EventCategory | "all" {
  if (raw === "work" || raw === "study" || raw === "personal") return raw;
  return "all";
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const workspaceId = sanitizeWorkspaceId(searchParams.get("workspaceId"));
    const categoryFilter = parseCategory(searchParams.get("category"));
    const download = searchParams.get("download") === "1";

    const dbRes = await getWorkspaceFromDb(workspaceId);
    let state = createSamplePlannerState();

    if (dbRes.exists && dbRes.data) {
      const parsed = validateAndParseState(JSON.stringify(dbRes.data));
      if (parsed.ok) {
        state = parsed.state;
      }
    }

    const ics = generatePlannerIcs(state, { categoryFilter });

    const headers: Record<string, string> = {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    };

    if (download) {
      headers["Content-Disposition"] = 'attachment; filename="lich-banh-bao.ics"';
    } else {
      headers["Content-Disposition"] = 'inline; filename="lich-banh-bao.ics"';
    }

    return new NextResponse(ics, {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("GET /api/calendar.ics error:", error);
    return NextResponse.json(
      { error: "Không thể xuất lịch .ics từ Neon PostgreSQL." },
      { status: 500 }
    );
  }
}
