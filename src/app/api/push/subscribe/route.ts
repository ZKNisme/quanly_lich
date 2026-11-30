import { NextResponse } from "next/server";
import {
  deletePushSubscription,
  listPushSubscriptions,
  upsertPushSubscription,
} from "@/lib/db";

export const dynamic = "force-dynamic";

function sanitizeWorkspaceId(raw?: string | null): string {
  if (!raw) return "default";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 48) || "default";
}

interface SubscribeBody {
  workspaceId?: string;
  deviceLabel?: string;
  subscription?: {
    endpoint?: string;
    keys?: {
      p256dh?: string;
      auth?: string;
    };
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SubscribeBody;
    const sub = body.subscription;
    const endpoint = sub?.endpoint?.trim();
    const p256dh = sub?.keys?.p256dh?.trim();
    const auth = sub?.keys?.auth?.trim();

    if (!endpoint || !p256dh || !auth || !endpoint.startsWith("https://")) {
      return NextResponse.json(
        { error: "Dữ liệu đăng ký Push không hợp lệ." },
        { status: 400 }
      );
    }

    const workspaceId = sanitizeWorkspaceId(body.workspaceId);
    const userAgent = request.headers.get("user-agent") ?? "";
    const inferredLabel =
      body.deviceLabel?.trim() ||
      (/iPhone/i.test(userAgent)
        ? "iPhone"
        : /iPad/i.test(userAgent)
          ? "iPad"
          : /Android/i.test(userAgent)
            ? "Android"
            : "Trình duyệt máy tính");

    await upsertPushSubscription({
      endpoint,
      p256dh,
      auth,
      userAgent,
      deviceLabel: inferredLabel,
      workspaceId,
    });

    const subs = await listPushSubscriptions(workspaceId);
    return NextResponse.json({
      ok: true,
      subscriptionCount: subs.length,
    });
  } catch (error) {
    console.error("POST /api/push/subscribe error:", error);
    return NextResponse.json(
      { error: "Không thể lưu đăng ký thông báo." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const body = (await request.json()) as {
      endpoint?: string;
      workspaceId?: string;
    };
    const endpoint = body.endpoint?.trim();
    if (!endpoint) {
      return NextResponse.json(
        { error: "Thiếu endpoint cần hủy đăng ký." },
        { status: 400 }
      );
    }

    await deletePushSubscription(endpoint);
    const workspaceId = sanitizeWorkspaceId(body.workspaceId);
    const subs = await listPushSubscriptions(workspaceId);

    return NextResponse.json({
      ok: true,
      subscriptionCount: subs.length,
    });
  } catch (error) {
    console.error("DELETE /api/push/subscribe error:", error);
    return NextResponse.json(
      { error: "Không thể hủy đăng ký thông báo." },
      { status: 500 }
    );
  }
}
