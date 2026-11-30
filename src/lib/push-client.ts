"use client";

export interface ClientPushEnvironment {
  isIos: boolean;
  isStandalone: boolean;
  isSecureContext: boolean;
  supportsServiceWorker: boolean;
  supportsPush: boolean;
  supportsNotifications: boolean;
  notificationPermission: NotificationPermission | "unsupported";
}

export function detectClientEnvironment(): ClientPushEnvironment {
  if (typeof window === "undefined") {
    return {
      isIos: false,
      isStandalone: false,
      isSecureContext: false,
      supportsServiceWorker: false,
      supportsPush: false,
      supportsNotifications: false,
      notificationPermission: "unsupported",
    };
  }

  const ua = window.navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);

  const navStandalone = (
    window.navigator as Navigator & { standalone?: boolean }
  ).standalone;
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    navStandalone === true;

  const supportsServiceWorker = "serviceWorker" in window.navigator;
  const supportsPush = "PushManager" in window;
  const supportsNotifications = "Notification" in window;

  return {
    isIos,
    isStandalone,
    isSecureContext: Boolean(window.isSecureContext),
    supportsServiceWorker,
    supportsPush,
    supportsNotifications,
    notificationPermission: supportsNotifications
      ? Notification.permission
      : "unsupported",
  };
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    return reg;
  } catch {
    return null;
  }
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeDevicePush(vapidPublicKey: string): Promise<
  | { ok: true; subscription: PushSubscription; subscriptionCount: number }
  | { ok: false; error: string }
> {
  if (typeof window === "undefined") {
    return { ok: false, error: "Chỉ hỗ trợ trên trình duyệt." };
  }
  if (!("Notification" in window) || !("PushManager" in window)) {
    return {
      ok: false,
      error:
        "Trình duyệt này chưa hỗ trợ Web Push. Trên iPhone, hãy mở app từ icon ngoài Màn hình chính.",
    };
  }

  try {
    // CRITICAL FOR iOS SAFARI: requestPermission MUST run directly in the click gesture before any other await!
    let permission = Notification.permission;
    if (permission !== "granted") {
      permission = await Notification.requestPermission();
    }

    if (permission !== "granted") {
      return {
        ok: false,
        error:
          "Bạn đã chặn quyền thông báo. Trên iPhone: vào Cài đặt → Thông báo → Lịch Bánh Bao để bật lại.",
      };
    }

    let reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) {
      reg = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
    }
    const readyReg = await navigator.serviceWorker.ready;
    const activeReg = readyReg ?? reg;

    const appServerKey = urlBase64ToUint8Array(vapidPublicKey);
    let subscription = await activeReg.pushManager.getSubscription();

    if (subscription) {
      // Check if existing subscription matches current VAPID key; re-subscribe if changed
      const existingKey = subscription.options?.applicationServerKey;
      if (existingKey) {
        const existingBytes = new Uint8Array(existingKey);
        const mismatch =
          existingBytes.length !== appServerKey.length ||
          existingBytes.some((b, idx) => b !== appServerKey[idx]);
        if (mismatch) {
          await subscription.unsubscribe().catch(() => undefined);
          subscription = null;
        }
      }
    }

    if (!subscription) {
      subscription = await activeReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      });
    }

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      subscriptionCount?: number;
      error?: string;
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || "Không thể lưu đăng ký thông báo lên server.",
      };
    }

    return {
      ok: true,
      subscription,
      subscriptionCount: data.subscriptionCount ?? 1,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Không thể đăng ký thông báo đẩy trên thiết bị này.";
    return { ok: false, error: message };
  }
}

export async function unsubscribeDevicePush(): Promise<{
  ok: boolean;
  subscriptionCount?: number;
  error?: string;
}> {
  try {
    const existing = await getExistingPushSubscription();
    if (!existing) {
      return { ok: true };
    }
    const endpoint = existing.endpoint;
    await existing.unsubscribe();

    const res = await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      subscriptionCount?: number;
    };
    return { ok: true, subscriptionCount: data.subscriptionCount };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Không thể tắt thông báo đẩy.",
    };
  }
}
