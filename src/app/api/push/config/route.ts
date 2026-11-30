import { NextResponse } from "next/server";
import { listPushSubscriptions } from "@/lib/db";
import { getOrCreatePushConfig } from "@/lib/push-server";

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

    const [config, subs] = await Promise.all([
      getOrCreatePushConfig(workspaceId),
      listPushSubscriptions(workspaceId),
    ]);

    return NextResponse.json(
      {
        vapidPublicKey: config.vapidPublicKey,
        subscriptionCount: subs.length,
        devices: subs.map((s) => ({
          deviceLabel: s.deviceLabel || "Thiết bị iOS/Web",
          updatedAt: s.updatedAt,
        })),
        cronToken: config.cronToken,
        vapidSource: config.source,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("GET /api/push/config error:", error);
    return NextResponse.json(
      { error: "Không thể khởi tạo cấu hình Web Push." },
      { status: 500 }
    );
  }
}
