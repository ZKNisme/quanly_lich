// Lịch Bánh Bao — iOS & Web Push Service Worker

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {
    title: "🥟 Lịch Bánh Bao",
    body: "Bạn có nhắc lịch mới!",
    url: "/",
    tag: "lich-banh-bao",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        data = {
          ...data,
          ...parsed,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) {
        data.body = text;
      }
    }
  }

  const options = {
    body: data.body || "Bạn có lịch trình sắp tới.",
    icon: data.icon || "/icon-192.png",
    badge: data.badge || "/icon-192.png",
    tag: data.tag || "lich-banh-bao",
    renotify: true,
    data: {
      url: data.url || "/",
    },
  };

  const tasks = [self.registration.showNotification(data.title || "🥟 Lịch Bánh Bao", options)];

  if (
    typeof self.navigator !== "undefined" &&
    typeof self.navigator.setAppBadge === "function" &&
    typeof data.badgeCount === "number"
  ) {
    tasks.push(
      self.navigator.setAppBadge(data.badgeCount).catch(() => undefined)
    );
  }

  event.waitUntil(Promise.all(tasks));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl =
    (event.notification &&
      event.notification.data &&
      event.notification.data.url) ||
    "/";

  event.waitUntil(
    (async () => {
      if (
        typeof self.navigator !== "undefined" &&
        typeof self.navigator.clearAppBadge === "function"
      ) {
        await self.navigator.clearAppBadge().catch(() => undefined);
      }

      const allClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      const resolvedTarget = new URL(targetUrl, self.location.origin).href;

      for (const client of allClients) {
        if ("focus" in client) {
          if (client.url === resolvedTarget) {
            return client.focus();
          }
          if ("navigate" in client && client.url.startsWith(self.location.origin)) {
            await client.navigate(resolvedTarget).catch(() => undefined);
            return client.focus();
          }
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(resolvedTarget);
      }
    })()
  );
});
