import { NextResponse } from "next/server";
import {
  getOrCreatePushConfig,
  sendPushToSingleSubscription,
  sendPushToWorkspace,
} from "@/lib/push-server";

export const dynamic = "force-dynamic";

function sanitizeWorkspaceId(raw?: string | null): string {
  if (!raw) return "default";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 48) || "default";
}

interface TestPushBody {
  workspaceId?: string;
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
    const body = (await request.json().catch(() => ({}))) as TestPushBody;
    const workspaceId = sanitizeWorkspaceId(body.workspaceId);

    const payload = {
      title: "🥟 Lịch Bánh Bao — Thông báo đã sẵn sàng!",
      body: "Tuyệt vời! iPhone của bạn sẽ nhận nhắc lịch học, ca làm và chốt lương tự động.",
      url: "/",
      tag: `test-push-${Date.now()}`,
    };

    const sub = body.subscription;
    if (sub?.endpoint && sub?.keys?.p256dh && sub?.keys?.auth) {
      const config = await getOrCreatePushConfig(workspaceId);
      const single = await sendPushToSingleSubscription(
        {
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
        },
        payload,
        config
      );

      if (!single.ok) {
        return NextResponse.json(
          { ok: false, error: single.error || "Không gửi được thông báo thử." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        delivered: 1,
        totalDevices: 1,
      });
    }

    const result = await sendPushToWorkspace(workspaceId, payload);
    if (result.totalDevices === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Chưa có thiết bị nào bật thông báo đẩy.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: result.delivered > 0,
      ...result,
    });
  } catch (error) {
    console.error("POST /api/push/test error:", error);
    return NextResponse.json(
      { ok: false, error: "Lỗi máy chủ khi gửi thông báo thử." },
      { status: 500 }
    );
  }
}
