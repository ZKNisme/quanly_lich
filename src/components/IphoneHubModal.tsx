"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  CalendarPlus,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  LayoutGrid,
  Loader2,
  Play,
  Send,
  X,
} from "lucide-react";
import {
  IOS_EASE,
  IOS_PILL_SPRING,
  IOS_VIEW_TRANSITION,
  ModalSheet,
} from "@/components/MotionPrimitives";
import { formatCurrencyCompact } from "@/lib/job-meta";
import { buildWidgetSnapshot } from "@/lib/notification-engine";
import {
  detectClientEnvironment,
  getExistingPushSubscription,
  subscribeDevicePush,
  unsubscribeDevicePush,
  type ClientPushEnvironment,
} from "@/lib/push-client";
import { generateScriptableWidgetCode } from "@/lib/scriptable-widget";
import type {
  NotificationPreferences,
  PlannerState,
} from "@/types/schedule";

interface PushServerConfigResponse {
  vapidPublicKey?: string;
  subscriptionCount?: number;
  cronToken?: string;
}

interface IphoneHubModalProps {
  initialTab?: "notifications" | "widget";
  state: PlannerState;
  onUpdateNotifications: (next: NotificationPreferences) => void;
  onSubscriptionStatusChange: (subscribed: boolean) => void;
  onToast: (message: string) => void;
  onClose: () => void;
}

const LEAD_TIME_OPTIONS = [10, 15, 30, 60];

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
        checked ? "bg-[#FF7A00]" : "bg-stone-300"
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export function IphoneHubModal({
  initialTab = "notifications",
  state,
  onUpdateNotifications,
  onSubscriptionStatusChange,
  onToast,
  onClose,
}: IphoneHubModalProps) {
  const [activeTab, setActiveTab] = useState<"notifications" | "widget">(
    initialTab
  );
  const [env, setEnv] = useState<ClientPushEnvironment>(() =>
    detectClientEnvironment()
  );
  const [origin] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.origin : ""
  );

  const [loadingConfig, setLoadingConfig] = useState(true);
  const [vapidPublicKey, setVapidPublicKey] = useState("");
  const [cronToken, setCronToken] = useState("");
  const [isSubscribedHere, setIsSubscribedHere] = useState(false);
  const [busyAction, setBusyAction] = useState<
    null | "subscribe" | "unsubscribe" | "test" | "cron"
  >(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [showAdvancedCron, setShowAdvancedCron] = useState(false);
  const [showScriptableSteps, setShowScriptableSteps] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const prefs = state.settings.notifications;

  const widgetPreview = useMemo(
    () => buildWidgetSnapshot(state, new Date()),
    [state]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadPushStatus() {
      try {
        const [configRes, existingSub] = await Promise.all([
          fetch("/api/push/config", { cache: "no-store" }),
          getExistingPushSubscription(),
        ]);

        if (cancelled) return;
        const subActive = Boolean(existingSub);
        setIsSubscribedHere(subActive);
        onSubscriptionStatusChange(subActive);

        if (configRes.ok) {
          const data = (await configRes.json()) as PushServerConfigResponse;
          if (cancelled) return;
          setVapidPublicKey(data.vapidPublicKey ?? "");
          setCronToken(data.cronToken ?? "");
        } else {
          setStatusError("Không thể tải cấu hình thông báo.");
        }
      } catch {
        if (!cancelled) {
          setStatusError("Không thể kết nối máy chủ.");
        }
      } finally {
        if (!cancelled) {
          setLoadingConfig(false);
        }
      }
    }

    void loadPushStatus();
    return () => {
      cancelled = true;
    };
  }, [onSubscriptionStatusChange]);

  const copyText = async (key: string, text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(msg);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      onToast("Không copy tự động được.");
    }
  };

  const handleEnablePush = async () => {
    if (!vapidPublicKey) return;
    setBusyAction("subscribe");
    setStatusError(null);

    const result = await subscribeDevicePush(vapidPublicKey);
    setEnv(detectClientEnvironment());
    setBusyAction(null);

    if (!result.ok) {
      setStatusError(result.error);
      return;
    }

    setIsSubscribedHere(true);
    onSubscriptionStatusChange(true);
    if (!prefs.enabled) {
      onUpdateNotifications({ ...prefs, enabled: true });
    }
    onToast("Đã bật thông báo trên máy này!");
  };

  const handleDisablePush = async () => {
    setBusyAction("unsubscribe");
    setStatusError(null);
    const res = await unsubscribeDevicePush();
    setBusyAction(null);
    if (!res.ok) {
      setStatusError(res.error || "Không thể tắt thông báo.");
      return;
    }
    setIsSubscribedHere(false);
    onSubscriptionStatusChange(false);
    onToast("Đã tắt thông báo");
  };

  const handleSendTestPush = async () => {
    setBusyAction("test");
    setStatusError(null);
    try {
      const existing = await getExistingPushSubscription();
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: existing ? existing.toJSON() : undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusError(data.error || "Không gửi được thông báo thử.");
      } else {
        onToast("Đã gửi thông báo thử!");
      }
    } catch {
      setStatusError("Lỗi mạng khi gửi thử.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunCronNow = async () => {
    if (!cronToken) return;
    setBusyAction("cron");
    try {
      const res = await fetch(
        `/api/cron/notifications?token=${encodeURIComponent(cronToken)}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as { ok?: boolean; sentCount?: number };
      if (res.ok && data.ok) {
        onToast(
          (data.sentCount ?? 0) > 0
            ? `Đã gửi ${data.sentCount} thông báo đến hạn!`
            : "Chưa có lịch nào trong khung giờ nhắc."
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const toggleLeadMinutes = (mins: number) => {
    const exists = prefs.remindBeforeMinutes.includes(mins);
    const nextList = exists
      ? prefs.remindBeforeMinutes.filter((m) => m !== mins)
      : [...prefs.remindBeforeMinutes, mins].sort((a, b) => a - b);
    onUpdateNotifications({ ...prefs, remindBeforeMinutes: nextList });
  };

  const toggleCategory = (cat: "work" | "study" | "personal") => {
    onUpdateNotifications({
      ...prefs,
      categories: { ...prefs.categories, [cat]: !prefs.categories[cat] },
    });
  };

  const icsHttpsUrl = origin ? `${origin}/api/calendar.ics` : "/api/calendar.ics";
  const webcalUrl = origin
    ? `${origin.replace(/^https?:/, "webcal:")}/api/calendar.ics`
    : "/api/calendar.ics";
  const cronUrl =
    origin && cronToken
      ? `${origin}/api/cron/notifications?token=${cronToken}`
      : "";
  const scriptableCode = useMemo(
    () => generateScriptableWidgetCode(origin || "https://your-app.vercel.app"),
    [origin]
  );

  const handleOpenScriptable = async () => {
    try {
      await navigator.clipboard.writeText(scriptableCode);
      setCopiedKey("scriptable");
      onToast("Đã copy sẵn mã — chỉ cần bấm Dán trong Scriptable!");
      setTimeout(() => {
        setCopiedKey((prev) => (prev === "scriptable" ? null : prev));
      }, 2200);
    } catch {
      onToast("Đang mở Scriptable...");
    }

    // Jump directly into Scriptable's New Script editor on iPhone
    window.location.assign("scriptable:///add");
  };

  const needsIosHomeScreenFirst = env.isIos && !env.isStandalone;

  return (
    <ModalSheet
      onClose={onClose}
      panelClassName="max-w-md max-h-[88dvh] pb-[env(safe-area-inset-bottom)]"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between px-4 pt-2.5 pb-2.5 shrink-0">
        <h2 className="text-sm font-extrabold text-[#231F20]">
          Thông báo &amp; Tiện ích
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-50 text-[#231F20]/70 hover:bg-orange-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Clean Segmented Tabs with Sliding Pill */}
      <div className="px-4 pb-3 shrink-0">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-orange-50/70 border border-orange-200/60 p-1">
          {(
            [
              { id: "notifications", label: "Thông báo", Icon: Bell },
              { id: "widget", label: "Tiện ích", Icon: LayoutGrid },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "text-[#FFFDF9]"
                    : "text-[#231F20]/65 hover:text-[#231F20]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="iphone-hub-tab-pill"
                    transition={IOS_PILL_SPRING}
                    className="absolute inset-0 rounded-xl bg-[#231F20]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body with Tab Transition */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pb-5">
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === "notifications" ? (
            <motion.div
              key="tab-notifications"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              transition={IOS_VIEW_TRANSITION}
              className="space-y-3"
            >
              {/* Push Control Row */}
              {needsIosHomeScreenFirst ? (
                <div className="rounded-2xl border border-orange-200 bg-orange-50/70 px-3.5 py-3 text-xs text-[#231F20]/85 leading-relaxed">
                  Mở từ icon ngoài Màn hình chính để bật thông báo iPhone:{" "}
                  <strong>Chia sẻ (↑)</strong> →{" "}
                  <strong>Thêm vào MH chính</strong>.
                </div>
              ) : (
                <div className="rounded-2xl border border-orange-200/70 bg-white px-3.5 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#231F20]">
                      Thông báo đẩy
                    </div>
                    <div className="text-[11px] text-[#231F20]/55">
                      {loadingConfig
                        ? "Đang kiểm tra..."
                        : isSubscribedHere
                          ? "Đang bật trên máy này"
                          : "Chưa bật trên máy này"}
                    </div>
                  </div>

                  {!isSubscribedHere ? (
                    <button
                      type="button"
                      disabled={loadingConfig || busyAction !== null}
                      onClick={handleEnablePush}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF7A00] px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-600 active:scale-95 transition disabled:opacity-50"
                    >
                      {busyAction === "subscribe" && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Bật</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={handleSendTestPush}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#231F20] px-3 py-1.5 text-xs font-bold text-[#FFFDF9] hover:bg-black active:scale-95 transition disabled:opacity-50"
                      >
                        {busyAction === "test" ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Send className="h-3 w-3 text-[#FF7A00]" />
                        )}
                        <span>Thử</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={handleDisablePush}
                        className="rounded-xl px-2.5 py-1.5 text-xs font-bold text-[#231F20]/55 hover:bg-rose-50 hover:text-rose-600 transition"
                      >
                        Tắt
                      </button>
                    </div>
                  )}
                </div>
              )}

              {statusError && (
                <p className="rounded-2xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-semibold text-rose-700">
                  {statusError}
                </p>
              )}

              {/* Grouped iOS-Style Preferences List */}
              <div className="rounded-2xl border border-orange-200/70 bg-white divide-y divide-orange-100">
                {/* Remind Before */}
                <div className="px-3.5 py-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#231F20]">
                      Nhắc trước giờ
                    </span>
                    <ToggleSwitch
                      checked={prefs.enabled}
                      onChange={(enabled) =>
                        onUpdateNotifications({ ...prefs, enabled })
                      }
                      label="Bật lịch nhắc"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    {LEAD_TIME_OPTIONS.map((mins) => {
                      const active = prefs.remindBeforeMinutes.includes(mins);
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => toggleLeadMinutes(mins)}
                          className={`flex-1 rounded-xl border py-1.5 text-[11px] font-bold tabular-nums transition ${
                            active
                              ? "border-[#231F20] bg-[#231F20] text-[#FFFDF9]"
                              : "border-orange-200/70 bg-orange-50/30 text-[#231F20]/70"
                          }`}
                        >
                          {mins === 60 ? "1g" : `${mins}p`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Categories */}
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#231F20] shrink-0">
                    Loại lịch
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { key: "work", label: "Ca làm" },
                        { key: "study", label: "Học" },
                        { key: "personal", label: "Cá nhân" },
                      ] as const
                    ).map((cat) => {
                      const active = prefs.categories[cat.key];
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => toggleCategory(cat.key)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            active
                              ? "border-orange-300 bg-orange-50 text-[#231F20]"
                              : "border-transparent bg-stone-100 text-[#231F20]/45"
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Morning Summary */}
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#231F20]">
                    Tổng hợp sáng
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={prefs.morningSummaryTime}
                      disabled={!prefs.morningSummaryEnabled}
                      onChange={(e) =>
                        onUpdateNotifications({
                          ...prefs,
                          morningSummaryTime: e.target.value,
                        })
                      }
                      className="rounded-lg border border-orange-200/80 bg-orange-50/30 px-2 py-0.5 font-mono text-xs font-bold text-[#231F20] disabled:opacity-35"
                    />
                    <ToggleSwitch
                      checked={prefs.morningSummaryEnabled}
                      onChange={(v) =>
                        onUpdateNotifications({
                          ...prefs,
                          morningSummaryEnabled: v,
                        })
                      }
                      label="Tổng hợp sáng"
                    />
                  </div>
                </div>

                {/* Evening Summary */}
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#231F20]">
                    Lịch ngày mai
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={prefs.eveningSummaryTime}
                      disabled={!prefs.eveningSummaryEnabled}
                      onChange={(e) =>
                        onUpdateNotifications({
                          ...prefs,
                          eveningSummaryTime: e.target.value,
                        })
                      }
                      className="rounded-lg border border-orange-200/80 bg-orange-50/30 px-2 py-0.5 font-mono text-xs font-bold text-[#231F20] disabled:opacity-35"
                    />
                    <ToggleSwitch
                      checked={prefs.eveningSummaryEnabled}
                      onChange={(v) =>
                        onUpdateNotifications({
                          ...prefs,
                          eveningSummaryEnabled: v,
                        })
                      }
                      label="Nhắc lịch ngày mai"
                    />
                  </div>
                </div>

                {/* Shift End Check-in */}
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#231F20]">
                    Nhắc chốt giờ sau ca
                  </span>
                  <ToggleSwitch
                    checked={prefs.shiftEndReminderEnabled}
                    onChange={(v) =>
                      onUpdateNotifications({
                        ...prefs,
                        shiftEndReminderEnabled: v,
                      })
                    }
                    label="Nhắc chốt giờ sau ca"
                  />
                </div>
              </div>

              {/* Quiet Collapsible Advanced Cron Link */}
              {cronUrl && (
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedCron((v) => !v)}
                    className="w-full flex items-center justify-between px-1 py-1 text-[11px] font-bold text-[#231F20]/55 hover:text-[#231F20]"
                  >
                    <span>Cron chạy nền (cron-job.org mỗi 5p)</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        showAdvancedCron ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {showAdvancedCron && (
                      <motion.div
                        key="advanced-cron"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: IOS_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="mt-1.5 rounded-2xl border border-orange-200/70 bg-white p-3 space-y-2">
                          <div className="rounded-xl bg-orange-50/50 px-2.5 py-1.5 font-mono text-[10px] text-[#231F20]/75 break-all select-all">
                            {cronUrl}
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                copyText("cron", cronUrl, "Đã copy link Cron!")
                              }
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#231F20] py-1.5 text-[11px] font-bold text-white"
                            >
                              {copiedKey === "cron" ? (
                                <Check className="h-3 w-3 text-[#FF7A00]" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>
                                {copiedKey === "cron" ? "Đã copy" : "Copy link"}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={handleRunCronNow}
                              className="inline-flex items-center gap-1 rounded-xl border border-orange-200 px-3 py-1.5 text-[11px] font-bold text-[#231F20] hover:bg-orange-50"
                            >
                              {busyAction === "cron" ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Play className="h-3 w-3 text-[#FF7A00]" />
                              )}
                              <span>Chạy thử</span>
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </motion.div>
          ) : (
            /* TAB 2: WIDGETS (Minimal 2-option layout) */
            <motion.div
              key="tab-widget"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={IOS_VIEW_TRANSITION}
              className="space-y-3"
            >
              {/* Option A: Native Apple Calendar Widget */}
              <div className="rounded-2xl border border-[#C3E5AE] bg-[#ECF7E4]/50 p-3.5 space-y-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-[#231F20]">
                      Widget Lịch gốc iPhone
                    </h3>
                    <span className="rounded-lg bg-white/80 px-2 py-0.5 text-[10px] font-bold text-[#276723]">
                      Khuyên dùng
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#231F20]/70">
                    Đồng bộ vào Apple Calendar để thêm Widget MH chính &amp;
                    báo chuông gốc iOS.
                  </p>
                </div>

                <div className="flex gap-1.5">
                  <a
                    href={webcalUrl}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#276723] py-2 px-3 text-xs font-bold text-white hover:bg-[#1e511b] active:scale-[0.99] transition"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>Thêm vào Lịch iPhone</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      copyText("ics", icsHttpsUrl, "Đã copy link lịch .ics!")
                    }
                    aria-label="Copy link lịch .ics"
                    title="Copy link .ics"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C3E5AE] bg-white text-[#231F20]/75 hover:bg-[#ECF7E4]"
                  >
                    {copiedKey === "ics" ? (
                      <Check className="h-3.5 w-3.5 text-[#276723]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Option B: Custom Bánh Bao Widget via Scriptable */}
              <div className="rounded-2xl border border-orange-200/70 bg-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-[#231F20]">
                      Widget Bánh Bao (Scriptable)
                    </h3>
                    <p className="text-[11px] text-[#231F20]/60">
                      Hiện lịch hôm nay + thu nhập tuần ngoài MH chính
                    </p>
                  </div>
                  <Link
                    href="/widget"
                    onClick={onClose}
                    className="inline-flex items-center gap-1 rounded-lg bg-orange-50 px-2 py-1 text-[10.5px] font-bold text-[#FF7A00] hover:bg-orange-100 shrink-0"
                  >
                    <span>Xem</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {/* Compact Live Preview */}
                <div className="rounded-2xl border border-orange-200/70 bg-gradient-to-b from-[#F6FAD9] to-[#E5F2D4] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-extrabold text-[#231F20]">
                      🥟 {widgetPreview.todayFullLabel} (
                      {widgetPreview.todayShortDate})
                    </span>
                    <span className="font-bold text-[#276723] tabular-nums">
                      {formatCurrencyCompact(widgetPreview.income.weekTotal)} •{" "}
                      {widgetPreview.income.monthPercent}%
                    </span>
                  </div>

                  {widgetPreview.todayEvents.length > 0 ? (
                    <div className="space-y-1">
                      {widgetPreview.todayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center gap-1.5 rounded-lg bg-[#FFFDF9] px-2 py-1 text-[10.5px]"
                        >
                          <span
                            className={`h-3 w-1 rounded-full shrink-0 ${
                              ev.category === "work"
                                ? "bg-[#FF7A00]"
                                : ev.category === "study"
                                  ? "bg-sky-500"
                                  : "bg-rose-500"
                            }`}
                          />
                          <span className="font-mono font-bold tabular-nums shrink-0">
                            {ev.startTime}
                          </span>
                          <span className="font-bold truncate">
                            {ev.displayTitle}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg bg-[#FFFDF9] px-2.5 py-1.5 text-[10.5px] font-semibold text-[#276723]">
                      Hôm nay trống lịch
                    </div>
                  )}
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleOpenScriptable}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#231F20] py-2 px-3 text-xs font-bold text-[#FFFDF9] hover:bg-black transition"
                  >
                    {copiedKey === "scriptable" ? (
                      <Check className="h-3.5 w-3.5 text-[#FF7A00]" />
                    ) : (
                      <ExternalLink className="h-3.5 w-3.5 text-[#FF7A00]" />
                    )}
                    <span>
                      {copiedKey === "scriptable"
                        ? "Đã copy • Đang mở Scriptable"
                        : "Mở trong Scriptable"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowScriptableSteps((v) => !v)}
                    className="rounded-xl border border-orange-200 px-3 py-2 text-xs font-bold text-[#231F20]/75 hover:bg-orange-50"
                  >
                    Cách cài
                  </button>
                </div>

                <AnimatePresence initial={false}>
                  {showScriptableSteps && (
                    <motion.ol
                      key="scriptable-steps"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: IOS_EASE }}
                      className="overflow-hidden pt-1.5 border-t border-orange-100 space-y-1 text-[11px] text-[#231F20]/75 leading-relaxed"
                    >
                      <li>
                        1. Chưa có app?{" "}
                        <a
                          href="https://apps.apple.com/app/id1405459188"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-[#FF7A00] underline"
                        >
                          Tải Scriptable miễn phí
                        </a>
                        .
                      </li>
                      <li>
                        2. Bấm <strong>Mở trong Scriptable</strong> (tự copy mã
                        &amp; nhảy thẳng sang trang tạo mới) → bấm{" "}
                        <strong>Dán</strong> → lưu.
                      </li>
                      <li>
                        3. Giữ Màn hình chính → <strong>+</strong> → chọn{" "}
                        <strong>Scriptable</strong> → giữ Widget →{" "}
                        <strong>Sửa tiện ích</strong> → chọn script vừa lưu.
                      </li>
                    </motion.ol>
                  )}
                </AnimatePresence>
              </div>

              {!env.isStandalone && (
                <p className="px-1 text-center text-[11px] text-[#231F20]/55">
                  Mẹo: Trong Safari bấm <strong>Chia sẻ (↑)</strong> →{" "}
                  <strong>Thêm vào MH chính</strong> để mở như app.
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ModalSheet>
  );
}
