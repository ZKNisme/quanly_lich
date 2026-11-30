import { NextResponse } from "next/server";
import {
  getWorkspaceFromDb,
  hasNotificationBeenSent,
  markNotificationSent,
  pruneOldNotificationLogs,
} from "@/lib/db";
import { computeDueNotifications } from "@/lib/notification-engine";
import { getOrCreatePushConfig, sendPushToWorkspace } from "@/lib/push-server";
import { validateAndParseState } from "@/lib/storage";

export const dynamic = "force-dynamic";

function sanitizeWorkspaceId(raw: string | null): string {
  if (!raw) return "default";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.slice(0, 48) || "default";
}

function isAuthorizedCronRequest(
  request: Request,
  expectedToken: string
): boolean {
  const url = new URL(request.url);
  const queryToken = url.searchParams.get("token")?.trim();
  const authHeader = request.headers.get("authorization")?.trim() ?? "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (queryToken && queryToken === expectedToken) return true;
  if (bearerToken && bearerToken === expectedToken) return true;

  // Allow Vercel's own daily Cron scheduler when CRON_SECRET isn't configured in Vercel env
  const isVercelCronHeader =
    request.headers.get("x-vercel-cron") === "1" ||
    (request.headers.get("user-agent") ?? "").includes("vercel-cron");
  if (!process.env.CRON_SECRET && isVercelCronHeader) {
    return true;
  }

  return false;
}

async function handleCron(request: Request) {
  try {
    const url = new URL(request.url);
    const workspaceId = sanitizeWorkspaceId(url.searchParams.get("workspaceId"));
    const config = await getOrCreatePushConfig(workspaceId);

    if (!isAuthorizedCronRequest(request, config.cronToken)) {
      return NextResponse.json(
        { error: "Token xác thực cron không hợp lệ." },
        { status: 401 }
      );
    }

    const dbWorkspace = await getWorkspaceFromDb(workspaceId);
    if (!dbWorkspace.exists || !dbWorkspace.data) {
      return NextResponse.json({
        ok: true,
        message: "Chưa có dữ liệu lịch trong database.",
        sentCount: 0,
      });
    }

    const parsed = validateAndParseState(JSON.stringify(dbWorkspace.data));
    if (!parsed.ok) {
      return NextResponse.json(
        { error: "Dữ liệu lịch trong database không hợp lệ." },
        { status: 500 }
      );
    }

    const now = new Date();
    const { zoned, notifications } = computeDueNotifications(parsed.state, now);

    let sentCount = 0;
    let skippedDuplicate = 0;
    let deliveredDevicesTotal = 0;
    const errors: string[] = [];
    const sentTitles: string[] = [];

    for (const notif of notifications) {
      const alreadySent = await hasNotificationBeenSent(notif.dedupeKey);
      if (alreadySent) {
        skippedDuplicate += 1;
        continue;
      }

      const dispatch = await sendPushToWorkspace(workspaceId, {
        title: notif.title,
        body: notif.body,
        url: notif.url,
        tag: notif.tag,
      });

      if (dispatch.delivered > 0) {
        await markNotificationSent(notif.dedupeKey, workspaceId);
        sentCount += 1;
        deliveredDevicesTotal += dispatch.delivered;
        sentTitles.push(notif.title);
      } else if (dispatch.totalDevices === 0) {
        // No devices subscribed yet; don't mark as sent so if user subscribes right after they can still receive
        errors.push("Chưa có thiết bị đăng ký nhận thông báo.");
      }

      if (dispatch.errors.length > 0) {
        errors.push(...dispatch.errors);
      }
    }

    // Opportunistic cleanup of old dedupe rows
    if (zoned.minute < 10) {
      await pruneOldNotificationLogs().catch(() => undefined);
    }

    return NextResponse.json(
      {
        ok: true,
        checkedAt: now.toISOString(),
        localDate: zoned.isoDate,
        localTime: zoned.nowTime,
        timezone: zoned.timezone,
        dueFound: notifications.length,
        sentCount,
        skippedDuplicate,
        deliveredDevicesTotal,
        sentTitles,
        ...(errors.length > 0 ? { errors } : {}),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Cron notifications error:", error);
    return NextResponse.json(
      { error: "Lỗi xử lý cron thông báo." },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
