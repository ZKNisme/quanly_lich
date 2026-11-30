"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  X,
} from "lucide-react";
import { IOS_EASE, ModalSheet } from "@/components/MotionPrimitives";
import { formatCurrencyCompact } from "@/lib/job-meta";
import { generateScriptableWidgetCode } from "@/lib/scriptable-widget";
import { buildWidgetSnapshot } from "@/lib/widget-engine";
import type { PlannerState } from "@/types/schedule";

interface WidgetHubModalProps {
  state: PlannerState;
  onUpdateCalendarAlertMinutes: (minutes: number) => void;
  onToast: (message: string) => void;
  onClose: () => void;
}

const ALERT_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: "Tắt" },
  { value: 15, label: "15p" },
  { value: 30, label: "30p" },
  { value: 60, label: "1g" },
];

export function WidgetHubModal({
  state,
  onUpdateCalendarAlertMinutes,
  onToast,
  onClose,
}: WidgetHubModalProps) {
  const [origin] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.origin : ""
  );
  const [isStandalone] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const navStandalone = (
      window.navigator as Navigator & { standalone?: boolean }
    ).standalone;
    return (
      window.matchMedia?.("(display-mode: standalone)").matches ||
      navStandalone === true
    );
  });

  const [showScriptableSteps, setShowScriptableSteps] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const alertMinutes = state.settings.calendarAlertMinutes ?? 30;

  const widgetPreview = useMemo(
    () => buildWidgetSnapshot(state, new Date()),
    [state]
  );

  const icsHttpsUrl = origin ? `${origin}/api/calendar.ics` : "/api/calendar.ics";
  const webcalUrl = origin
    ? `${origin.replace(/^https?:/, "webcal:")}/api/calendar.ics`
    : "/api/calendar.ics";

  const scriptableCode = useMemo(
    () => generateScriptableWidgetCode(origin || "https://your-app.vercel.app"),
    [origin]
  );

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

    window.location.assign("scriptable:///add");
  };

  return (
    <ModalSheet
      onClose={onClose}
      panelClassName="max-w-md max-h-[88dvh] pb-[env(safe-area-inset-bottom)]"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between px-4 pt-2.5 pb-3 shrink-0">
        <h2 className="text-sm font-extrabold text-[#231F20]">
          Tiện ích Màn hình chính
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

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 pb-5 space-y-3">
        {/* Option 1: Native Apple Calendar Widget */}
        <div className="rounded-2xl border border-[#C3E5AE] bg-[#ECF7E4]/50 p-3.5 space-y-3">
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
              Đồng bộ vào Apple Calendar để thêm Widget MH chính &amp; tự báo
              chuông gốc iOS.
            </p>
          </div>

          {/* Native iOS Calendar Alert Lead Time */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#231F20]/75 shrink-0">
              Báo chuông trước
            </span>
            <div className="flex items-center gap-1">
              {ALERT_OPTIONS.map((opt) => {
                const active = alertMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateCalendarAlertMinutes(opt.value)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-bold tabular-nums transition ${
                      active
                        ? "border-[#276723] bg-[#276723] text-white"
                        : "border-[#C3E5AE] bg-white/90 text-[#231F20]/70 hover:bg-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-1.5">
            <a
              href={webcalUrl}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#276723] py-2 px-3 text-xs font-bold text-white hover:bg-[#1e511b] transition"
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

        {/* Option 2: Custom Bánh Bao Widget via Scriptable */}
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
                🥟 {widgetPreview.todayFullLabel} ({widgetPreview.todayShortDate}
                )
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
                    <span className="font-bold truncate">{ev.displayTitle}</span>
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
                  2. Bấm <strong>Mở trong Scriptable</strong> (tự copy mã &amp;
                  nhảy thẳng sang trang tạo mới) → bấm <strong>Dán</strong> →
                  lưu.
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

        {!isStandalone && (
          <p className="px-1 text-center text-[11px] text-[#231F20]/55">
            Mẹo: Trong Safari bấm <strong>Chia sẻ (↑)</strong> →{" "}
            <strong>Thêm vào MH chính</strong> để mở như app.
          </p>
        )}
      </div>
    </ModalSheet>
  );
}
