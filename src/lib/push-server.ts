import crypto from "crypto";
import { generateVAPIDKeys, sendNotification } from "web-push";
import {
  deletePushSubscription,
  getStoredPushConfig,
  insertPushConfigIfMissing,
  listPushSubscriptions,
  type StoredPushSubscription,
} from "@/lib/db";

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  badgeCount?: number;
}

export interface ResolvedPushConfig {
  vapidPublicKey: string;
  vapidPrivateKey: string;
  vapidSubject: string;
  cronToken: string;
  source: "env" | "db";
}

function getVapidSubject(): string {
  const raw = process.env.VAPID_SUBJECT?.trim();
  if (raw && (raw.startsWith("mailto:") || raw.startsWith("https://"))) {
    return raw;
  }
  const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
  if (prodHost && prodHost.includes(".") && !prodHost.includes("localhost")) {
    return `mailto:notify@${prodHost}`;
  }
  return "mailto:notify@quanly-lich.vercel.app";
}

export async function getOrCreatePushConfig(
  workspaceId: string = "default"
): Promise<ResolvedPushConfig> {
  const envPublic =
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ||
    process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const envCronSecret = process.env.CRON_SECRET?.trim();

  if (envPublic && envPrivate) {
    let cronToken = envCronSecret || "";
    if (!cronToken) {
      const stored = await getStoredPushConfig(workspaceId);
      if (stored?.cronToken) {
        cronToken = stored.cronToken;
      } else {
        const created = await insertPushConfigIfMissing(
          {
            vapidPublicKey: envPublic,
            vapidPrivateKey: envPrivate,
            cronToken: crypto.randomBytes(18).toString("hex"),
          },
          workspaceId
        );
        cronToken = created.cronToken;
      }
    }

    return {
      vapidPublicKey: envPublic,
      vapidPrivateKey: envPrivate,
      vapidSubject: getVapidSubject(),
      cronToken,
      source: "env",
    };
  }

  const existing = await getStoredPushConfig(workspaceId);
  if (existing) {
    return {
      vapidPublicKey: existing.vapidPublicKey,
      vapidPrivateKey: existing.vapidPrivateKey,
      vapidSubject: getVapidSubject(),
      cronToken: envCronSecret || existing.cronToken,
      source: "db",
    };
  }

  const generated = generateVAPIDKeys();
  const saved = await insertPushConfigIfMissing(
    {
      vapidPublicKey: generated.publicKey,
      vapidPrivateKey: generated.privateKey,
      cronToken: crypto.randomBytes(18).toString("hex"),
    },
    workspaceId
  );

  return {
    vapidPublicKey: saved.vapidPublicKey,
    vapidPrivateKey: saved.vapidPrivateKey,
    vapidSubject: getVapidSubject(),
    cronToken: envCronSecret || saved.cronToken,
    source: "db",
  };
}

export async function sendPushToSingleSubscription(
  sub: Pick<StoredPushSubscription, "endpoint" | "p256dh" | "auth">,
  payload: PushNotificationPayload,
  config: ResolvedPushConfig
): Promise<{ ok: boolean; expired?: boolean; error?: string }> {
  const jsonBody = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/",
    tag: payload.tag || "lich-banh-bao",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    badgeCount: payload.badgeCount,
  });

  try {
    await sendNotification(
      {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      },
      jsonBody,
      {
        TTL: 60 * 30,
        urgency: "high",
        vapidDetails: {
          subject: config.vapidSubject,
          publicKey: config.vapidPublicKey,
          privateKey: config.vapidPrivateKey,
        },
      }
    );
    return { ok: true };
  } catch (err: unknown) {
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : 0;
    const message =
      err instanceof Error ? err.message : "Lỗi gửi Web Push";

    if (statusCode === 404 || statusCode === 410) {
      await deletePushSubscription(sub.endpoint);
      return { ok: false, expired: true, error: `Subscription hết hạn (${statusCode})` };
    }

    return { ok: false, error: message };
  }
}

export async function sendPushToWorkspace(
  workspaceId: string,
  payload: PushNotificationPayload
): Promise<{
  totalDevices: number;
  delivered: number;
  expiredRemoved: number;
  errors: string[];
}> {
  const [config, subs] = await Promise.all([
    getOrCreatePushConfig(workspaceId),
    listPushSubscriptions(workspaceId),
  ]);

  if (subs.length === 0) {
    return {
      totalDevices: 0,
      delivered: 0,
      expiredRemoved: 0,
      errors: [],
    };
  }

  let delivered = 0;
  let expiredRemoved = 0;
  const errors: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      const res = await sendPushToSingleSubscription(sub, payload, config);
      if (res.ok) {
        delivered += 1;
      } else if (res.expired) {
        expiredRemoved += 1;
      } else if (res.error) {
        errors.push(res.error);
      }
    })
  );

  return {
    totalDevices: subs.length,
    delivered,
    expiredRemoved,
    errors,
  };
}
