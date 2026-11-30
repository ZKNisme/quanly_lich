"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Briefcase,
  BookOpen,
  CheckCircle2,
  Clock,
  RefreshCw,
  Sparkles,
  Wallet,
} from "lucide-react";
import { BaoNhimLogo } from "@/components/BaoNhimLogo";
import { formatDurationVi, formatTimeRangeShort } from "@/lib/date-utils";
import { formatCurrencyCompact, formatCurrencyVnd } from "@/lib/job-meta";
import type { WidgetSnapshot } from "@/types/schedule";

interface WidgetGlanceViewProps {
  initialSnapshot: WidgetSnapshot;
}

export function WidgetGlanceView({ initialSnapshot }: WidgetGlanceViewProps) {
  const [snapshot, setSnapshot] = useState<WidgetSnapshot>(initialSnapshot);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/widget", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as WidgetSnapshot;
        setSnapshot(next);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      void refresh();
    }, 60_000);
    return () => clearInterval(id);
  }, [refresh]);

  const focusEvent = snapshot.currentEvent ?? snapshot.nextEvent;
  const allTodayDone =
    snapshot.todayEvents.length > 0 &&
    snapshot.todayEvents.every((ev) => ev.status === "past");
  const showTomorrow = snapshot.todayEvents.length === 0 || allTodayDone;
  const agendaList = showTomorrow
    ? snapshot.tomorrowEvents
    : snapshot.todayEvents;

  return (
    <div className="min-h-dvh w-full max-w-md mx-auto px-3.5 py-4 pb-10 space-y-3.5 text-[#231F20]">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BaoNhimLogo className="h-9 w-9 shrink-0" />
          <div>
            <h1 className="text-base font-extrabold leading-tight">
              {snapshot.todayFullLabel}, {snapshot.todayShortDate}
            </h1>
            <p className="text-[11px] font-semibold text-[#231F20]/60 tabular-nums">
              Cập nhật lúc {snapshot.nowTime} • Rảnh{" "}
              {formatDurationVi(snapshot.todayFreeMinutes)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refresh()}
            aria-label="Làm mới"
            className="flex h-9 w-9 items-center justify-center rounded-2xl border border-orange-200/70 bg-[#FFFDF9] text-[#231F20]/75 hover:text-[#FF7A00] active:scale-95 transition"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-2xl bg-[#231F20] px-3 h-9 text-xs font-bold text-[#FFFDF9] hover:bg-black transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Mở app</span>
          </Link>
        </div>
      </div>

      {/* Hero Spotlight Card (Like an iOS Medium Widget) */}
      <div className="rounded-3xl border border-orange-200/80 bg-[#FFFDF9] p-4 space-y-2.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          {focusEvent ? (
            <span
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[10.5px] font-extrabold ${
                focusEvent.status === "now"
                  ? "bg-[#FF7A00] text-white"
                  : "bg-[#ECF7E4] text-[#276723] border border-[#C3E5AE]"
              }`}
            >
              <Clock className="h-3 w-3" />
              {focusEvent.status === "now"
                ? `ĐANG DIỄN RA • CÒN ${formatDurationVi(focusEvent.remainingMinutes ?? 0)}`
                : focusEvent.isTomorrow
                  ? "LỊCH ĐẦU NGÀY MAI"
                  : `SẮP TỚI • SAU ${formatDurationVi(focusEvent.startsInMinutes ?? 0)}`}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-xl bg-[#ECF7E4] px-2.5 py-1 text-[10.5px] font-extrabold text-[#276723] border border-[#C3E5AE]">
              <Sparkles className="h-3 w-3" />
              TRỐNG LỊCH
            </span>
          )}

          {focusEvent?.payAmount != null && (
            <span className="text-xs font-extrabold text-[#276723] tabular-nums">
              {formatCurrencyVnd(focusEvent.payAmount)}
            </span>
          )}
        </div>

        {focusEvent ? (
          <div>
            <h2 className="text-lg font-extrabold text-[#231F20] leading-snug">
              {focusEvent.displayTitle}
            </h2>
            <p className="mt-0.5 font-mono text-xs font-bold text-[#FF7A00] tabular-nums">
              {formatTimeRangeShort(
                focusEvent.startTime,
                focusEvent.endTime,
                focusEvent.isOvernight
              )}
              {focusEvent.note ? ` • ${focusEvent.note}` : ""}
            </p>
          </div>
        ) : (
          <p className="text-sm font-bold text-[#231F20]/75">
            Hôm nay &amp; ngày mai chưa có lịch nào. Nghỉ ngơi thoải mái nhé!
          </p>
        )}
      </div>

      {/* Agenda List */}
      <div className="rounded-3xl border border-orange-200/70 bg-[#FFFDF9] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#231F20]/70">
            {showTomorrow ? "Lịch ngày mai" : "Lịch trình hôm nay"}
          </h2>
          <span className="text-[11px] font-bold text-[#231F20]/55 tabular-nums">
            {agendaList.length} mục
          </span>
        </div>

        {agendaList.length === 0 ? (
          <p className="py-3 text-center text-xs font-semibold text-[#231F20]/55">
            Không có lịch nào trong ngày này.
          </p>
        ) : (
          <div className="space-y-2">
            {agendaList.map((ev) => {
              const isPast = ev.status === "past";
              const isNow = ev.status === "now";
              const barColor =
                ev.category === "work"
                  ? "bg-[#FF7A00]"
                  : ev.category === "study"
                    ? "bg-sky-500"
                    : "bg-rose-500";
              return (
                <div
                  key={ev.id}
                  className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 transition ${
                    isNow
                      ? "border-orange-300 bg-orange-50/80"
                      : isPast
                        ? "border-orange-100 bg-orange-50/20 opacity-60"
                        : "border-orange-100 bg-white"
                  }`}
                >
                  <span className={`h-8 w-1 rounded-full shrink-0 ${barColor}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {ev.category === "work" ? (
                        <Briefcase className="h-3 w-3 text-[#FF7A00] shrink-0" />
                      ) : ev.category === "study" ? (
                        <BookOpen className="h-3 w-3 text-sky-600 shrink-0" />
                      ) : (
                        <Sparkles className="h-3 w-3 text-rose-500 shrink-0" />
                      )}
                      <span className="text-xs font-extrabold truncate">
                        {ev.displayTitle}
                      </span>
                      {ev.isCompleted && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#276723] shrink-0" />
                      )}
                    </div>
                    <p className="font-mono text-[11px] font-semibold text-[#231F20]/65 tabular-nums">
                      {formatTimeRangeShort(
                        ev.startTime,
                        ev.endTime,
                        ev.isOvernight
                      )}
                      {ev.note ? ` • ${ev.note}` : ""}
                    </p>
                  </div>
                  {ev.payAmount != null && (
                    <span className="text-xs font-extrabold text-[#276723] tabular-nums shrink-0">
                      {formatCurrencyCompact(ev.payAmount)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Income Mini Summary */}
      <div className="rounded-3xl border border-orange-200/70 bg-[#FFFDF9] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Wallet className="h-4 w-4 text-[#FF7A00]" />
            <span className="text-xs font-extrabold">Ví Lương nhanh</span>
          </div>
          <span className="rounded-xl bg-[#ECF7E4] px-2 py-0.5 text-[10.5px] font-bold text-[#276723] tabular-nums">
            {snapshot.income.monthPercent}% mục tiêu tháng
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-orange-100 bg-orange-50/40 p-2.5">
            <div className="text-[10.5px] font-bold text-[#231F20]/60">
              Tuần này ({snapshot.income.weekShifts} ca)
            </div>
            <div className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatCurrencyVnd(snapshot.income.weekTotal)}
            </div>
          </div>
          <div className="rounded-2xl border border-[#C3E5AE] bg-[#ECF7E4] p-2.5">
            <div className="text-[10.5px] font-bold text-[#276723]">
              Tháng này
            </div>
            <div className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatCurrencyVnd(snapshot.income.monthTotal)}
            </div>
          </div>
        </div>

        <div className="relative h-3 w-full overflow-hidden rounded-full border border-orange-200/80 bg-orange-50/70">
          <div
            style={{ width: `${snapshot.income.monthPercent}%` }}
            className="absolute inset-y-0 left-0 rounded-full bg-bao-striped transition-all"
          />
        </div>
      </div>
    </div>
  );
}
