import {
  DAY_FULL_LABELS,
  formatDurationVi,
  formatTimeRangeShort,
  getEffectiveEndMinutes,
  isOvernightShift,
  isWeeklyEventActiveOnDate,
  timeToMinutes,
} from "@/lib/date-utils";
import { formatCurrencyVnd } from "@/lib/job-meta";
import {
  calculateShiftPay,
  computePeriodIncomeSummary,
  isOccurrenceManuallyCompleted,
  resolveEventForDate,
  resolveJobForEvent,
} from "@/lib/payroll-engine";
import { buildDayTimeline, sortEventsChronologically } from "@/lib/schedule-engine";
import type {
  DayOfWeek,
  JobProfile,
  PlannerState,
  ScheduleEvent,
  WidgetEventItem,
  WidgetSnapshot,
} from "@/types/schedule";

export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

export interface ZonedNowParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  isoDate: string;
  dayOfWeek: DayOfWeek;
  minutesOfDay: number;
  nowTime: string;
  timezone: string;
  pseudoLocalDate: Date;
}

export interface DueNotification {
  dedupeKey: string;
  kind: "event_reminder" | "morning_summary" | "evening_summary" | "shift_end";
  title: string;
  body: string;
  url: string;
  tag: string;
}

export function resolveSafeTimezone(tz?: string | null): string {
  const candidate = (tz || "").trim() || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function getZonedNowParts(
  now: Date = new Date(),
  rawTimezone?: string | null
): ZonedNowParts {
  const timezone = resolveSafeTimezone(rawTimezone);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const getNum = (type: Intl.DateTimeFormatPartTypes, fallback: number) => {
    const found = parts.find((p) => p.type === type)?.value;
    const n = Number(found);
    return Number.isFinite(n) ? n : fallback;
  };

  const year = getNum("year", now.getUTCFullYear());
  const month = getNum("month", now.getUTCMonth() + 1);
  const day = getNum("day", now.getUTCDate());
  const rawHour = getNum("hour", 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = getNum("minute", 0);

  const isoDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const dayOfWeek = getDayOfWeekFromIso(isoDate);
  const minutesOfDay = hour * 60 + minute;
  const nowTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const pseudoLocalDate = new Date(year, month - 1, day, hour, minute, 0, 0);

  return {
    year,
    month,
    day,
    hour,
    minute,
    isoDate,
    dayOfWeek,
    minutesOfDay,
    nowTime,
    timezone,
    pseudoLocalDate,
  };
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utc.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getDayOfWeekFromIso(isoDate: string): DayOfWeek {
  const [y, m, d] = isoDate.split("-").map(Number);
  const utcDay = new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
  return ((utcDay + 6) % 7) as DayOfWeek;
}

export function getWeekKeyFromIso(isoDate: string): string {
  const dow = getDayOfWeekFromIso(isoDate);
  return addDaysIso(isoDate, -dow);
}

export function formatShortDateIso(isoDate: string): string {
  const [, m, d] = isoDate.split("-");
  return `${d}/${m}`;
}

export interface ResolvedDateOccurrence {
  originalEvent: ScheduleEvent;
  event: ScheduleEvent;
  isoDate: string;
  job: JobProfile | null;
  displayTitle: string;
  payAmount: number | null;
  isCompleted: boolean;
  isOvernight: boolean;
}

export function getResolvedEventsForIsoDate(
  state: PlannerState,
  isoDate: string
): ResolvedDateOccurrence[] {
  const dayOfWeek = getDayOfWeekFromIso(isoDate);
  const weekKey = getWeekKeyFromIso(isoDate);

  const matchingOriginal = state.events.filter((ev) => {
    if (ev.dayOfWeek !== dayOfWeek) return false;
    if (ev.repeatMode === "once") {
      return ev.weekKey === weekKey;
    }
    return isWeeklyEventActiveOnDate(ev, isoDate);
  });

  const sortedOriginals = sortEventsChronologically(matchingOriginal);

  return sortedOriginals.map((originalEvent) => {
    const resolved = resolveEventForDate(originalEvent, isoDate);
    const isWork = resolved.category === "work";
    const job = isWork ? resolveJobForEvent(resolved, state.jobs) : null;
    const pay = isWork
      ? calculateShiftPay(resolved, job, resolved.dayOfWeek)
      : null;
    const isCompleted = isWork
      ? isOccurrenceManuallyCompleted(originalEvent, isoDate)
      : false;
    const overnight = isOvernightShift(
      resolved.startTime,
      resolved.endTime,
      resolved.isOvernight
    );

    return {
      originalEvent,
      event: resolved,
      isoDate,
      job,
      displayTitle: isWork && job ? job.name : resolved.title,
      payAmount: pay ? pay.totalPay : null,
      isCompleted,
      isOvernight: overnight,
    };
  });
}

function toWidgetEventItem(
  occ: ResolvedDateOccurrence,
  nowMinutes: number,
  dayOffset: -1 | 0 | 1
): WidgetEventItem {
  const startRaw = timeToMinutes(occ.event.startTime) + dayOffset * 1440;
  const endRaw =
    getEffectiveEndMinutes(
      occ.event.startTime,
      occ.event.endTime,
      occ.event.isOvernight
    ) +
    dayOffset * 1440;

  let status: "past" | "now" | "upcoming" = "upcoming";
  let startsInMinutes: number | null = null;
  let remainingMinutes: number | null = null;

  if (nowMinutes >= endRaw) {
    status = "past";
  } else if (nowMinutes >= startRaw && nowMinutes < endRaw) {
    status = "now";
    remainingMinutes = Math.max(1, endRaw - nowMinutes);
  } else {
    status = "upcoming";
    startsInMinutes = Math.max(0, startRaw - nowMinutes);
  }

  return {
    id: `${occ.originalEvent.id}:${occ.isoDate}`,
    title: occ.event.title,
    displayTitle: occ.displayTitle,
    category: occ.event.category,
    isoDate: occ.isoDate,
    startTime: occ.event.startTime,
    endTime: occ.event.endTime,
    isOvernight: occ.isOvernight,
    note: occ.event.note || "",
    jobName: occ.job?.name ?? null,
    jobColor: occ.job?.color ?? null,
    payAmount: occ.payAmount,
    isCompleted: occ.isCompleted,
    status,
    startsInMinutes,
    remainingMinutes,
    ...(dayOffset === 1 ? { isTomorrow: true } : {}),
  };
}

export function buildWidgetSnapshot(
  state: PlannerState,
  now: Date = new Date(),
  overrideTimezone?: string | null
): WidgetSnapshot {
  const zoned = getZonedNowParts(
    now,
    overrideTimezone ?? state.settings.notifications?.timezone
  );
  const yesterdayIso = addDaysIso(zoned.isoDate, -1);
  const tomorrowIso = addDaysIso(zoned.isoDate, 1);

  const yesterdayOccs = getResolvedEventsForIsoDate(state, yesterdayIso);
  const todayOccs = getResolvedEventsForIsoDate(state, zoned.isoDate);
  const tomorrowOccs = getResolvedEventsForIsoDate(state, tomorrowIso);

  const carriedOverCurrent =
    yesterdayOccs
      .filter((occ) => occ.isOvernight)
      .map((occ) => toWidgetEventItem(occ, zoned.minutesOfDay, -1))
      .find((item) => item.status === "now") ?? null;

  const todayItems = todayOccs.map((occ) =>
    toWidgetEventItem(occ, zoned.minutesOfDay, 0)
  );
  const tomorrowItems = tomorrowOccs.map((occ) =>
    toWidgetEventItem(occ, zoned.minutesOfDay, 1)
  );

  const currentEvent =
    carriedOverCurrent ??
    todayItems.find((item) => item.status === "now") ??
    null;

  const nextEvent =
    todayItems.find((item) => item.status === "upcoming") ??
    tomorrowItems[0] ??
    null;

  const todayTimeline = buildDayTimeline(
    todayOccs.map((o) => o.event),
    state.settings
  );
  const todayFreeMinutes = todayTimeline.reduce(
    (sum, item) => (item.type === "free" ? sum + item.durationMinutes : sum),
    0
  );

  const weekSummary = computePeriodIncomeSummary(
    state.events,
    state.jobs,
    "this_week",
    zoned.pseudoLocalDate
  );
  const monthSummary = computePeriodIncomeSummary(
    state.events,
    state.jobs,
    "this_month",
    zoned.pseudoLocalDate
  );

  const monthGoal = Math.max(0, state.settings.monthlyIncomeGoal);
  const monthPercent =
    monthGoal > 0
      ? Math.min(100, Math.round((monthSummary.totalAmount / monthGoal) * 100))
      : 0;

  return {
    generatedAt: now.toISOString(),
    timezone: zoned.timezone,
    todayIso: zoned.isoDate,
    tomorrowIso,
    todayFullLabel: DAY_FULL_LABELS[zoned.dayOfWeek],
    todayShortDate: formatShortDateIso(zoned.isoDate),
    nowTime: zoned.nowTime,
    currentEvent,
    nextEvent,
    todayEvents: todayItems,
    tomorrowEvents: tomorrowItems,
    todayFreeMinutes,
    income: {
      weekTotal: weekSummary.totalAmount,
      weekEarned: weekSummary.earnedAmount,
      weekShifts: weekSummary.occurrences.length,
      monthTotal: monthSummary.totalAmount,
      monthEarned: monthSummary.earnedAmount,
      monthGoal,
      monthPercent,
    },
  };
}

function formatLeadPhrase(minutes: number): string {
  if (minutes === 0) return "đến giờ ngay";
  if (minutes < 60) return `còn ${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `còn ${h} tiếng` : `còn ${h}g ${m}p`;
}

function buildDaySummaryLine(occs: ResolvedDateOccurrence[]): string {
  const workCount = occs.filter((o) => o.event.category === "work").length;
  const studyCount = occs.filter((o) => o.event.category === "study").length;
  const personalCount = occs.filter((o) => o.event.category === "personal").length;

  const parts: string[] = [];
  if (workCount > 0) parts.push(`${workCount} ca làm`);
  if (studyCount > 0) parts.push(`${studyCount} buổi học`);
  if (personalCount > 0) parts.push(`${personalCount} lịch cá nhân`);
  return parts.join(", ");
}

export function computeDueNotifications(
  state: PlannerState,
  now: Date = new Date()
): { zoned: ZonedNowParts; notifications: DueNotification[] } {
  const prefs = state.settings.notifications;
  const zoned = getZonedNowParts(now, prefs?.timezone);

  if (!prefs || !prefs.enabled) {
    return { zoned, notifications: [] };
  }

  const due: DueNotification[] = [];
  const yesterdayIso = addDaysIso(zoned.isoDate, -1);
  const tomorrowIso = addDaysIso(zoned.isoDate, 1);

  const yesterdayOccs = getResolvedEventsForIsoDate(state, yesterdayIso);
  const todayOccs = getResolvedEventsForIsoDate(state, zoned.isoDate);
  const tomorrowOccs = getResolvedEventsForIsoDate(state, tomorrowIso);

  // 1. Pre-event reminders (today + tomorrow early morning that cross midnight)
  const leadTimes = prefs.remindBeforeMinutes ?? [];
  const checkCandidates: Array<{ occ: ResolvedDateOccurrence; dayOffset: 0 | 1 }> = [
    ...todayOccs.map((occ) => ({ occ, dayOffset: 0 as const })),
    ...tomorrowOccs.map((occ) => ({ occ, dayOffset: 1 as const })),
  ];

  for (const { occ, dayOffset } of checkCandidates) {
    const cat = occ.event.category;
    if (!prefs.categories[cat]) continue;

    const startOffset = timeToMinutes(occ.event.startTime) + dayOffset * 1440;
    const minutesUntilStart = startOffset - zoned.minutesOfDay;
    if (minutesUntilStart < -2) continue;

    for (const lead of leadTimes) {
      const targetMinute = startOffset - lead;
      const elapsed = zoned.minutesOfDay - targetMinute;
      // Trigger within a 12-minute window after the scheduled lead time
      if (elapsed >= 0 && elapsed <= 12) {
        const range = formatTimeRangeShort(
          occ.event.startTime,
          occ.event.endTime,
          occ.isOvernight
        );
        const leadLabel = formatLeadPhrase(lead);
        let title = "";
        const bodyParts: string[] = [`⏰ ${range}`];

        if (cat === "work") {
          title = `💼 Sắp tới ca ${occ.displayTitle} (${leadLabel})`;
          if (occ.payAmount !== null) {
            bodyParts.push(`Dự kiến ${formatCurrencyVnd(occ.payAmount)}`);
          }
        } else if (cat === "study") {
          title = `📚 Sắp vào học ${occ.displayTitle} (${leadLabel})`;
        } else {
          title = `🌟 Sắp đến lịch: ${occ.displayTitle} (${leadLabel})`;
        }

        if (occ.event.note) {
          bodyParts.push(occ.event.note);
        }

        due.push({
          dedupeKey: `ev:${occ.originalEvent.id}:${occ.isoDate}:m${lead}`,
          kind: "event_reminder",
          title,
          body: bodyParts.join(" • "),
          url: "/",
          tag: `event-${occ.originalEvent.id}-${occ.isoDate}`,
        });
      }
    }
  }

  // 2. Shift-end reminder (15 mins after work shift finishes if not yet confirmed)
  if (prefs.shiftEndReminderEnabled) {
    const shiftCandidates: Array<{ occ: ResolvedDateOccurrence; dayOffset: -1 | 0 }> = [
      ...yesterdayOccs
        .filter((occ) => occ.event.category === "work" && occ.isOvernight)
        .map((occ) => ({ occ, dayOffset: -1 as const })),
      ...todayOccs
        .filter((occ) => occ.event.category === "work" && !occ.isOvernight)
        .map((occ) => ({ occ, dayOffset: 0 as const })),
    ];

    for (const { occ, dayOffset } of shiftCandidates) {
      if (occ.isCompleted) continue;
      const endOffset =
        getEffectiveEndMinutes(
          occ.event.startTime,
          occ.event.endTime,
          occ.isOvernight
        ) +
        dayOffset * 1440;

      const targetMinute = endOffset + 15;
      const elapsed = zoned.minutesOfDay - targetMinute;
      if (elapsed >= 0 && elapsed <= 35) {
        const range = formatTimeRangeShort(
          occ.event.startTime,
          occ.event.endTime,
          occ.isOvernight
        );
        const payText =
          occ.payAmount !== null
            ? ` (${formatCurrencyVnd(occ.payAmount)})`
            : "";
        due.push({
          dedupeKey: `shift_end:${occ.originalEvent.id}:${occ.isoDate}`,
          kind: "shift_end",
          title: `✅ Tan ca ${occ.displayTitle} rồi!`,
          body: `Nhớ vào chốt giờ thực tế ca ${range}${payText} nhé.`,
          url: "/?tab=income",
          tag: `shift-end-${occ.originalEvent.id}-${occ.isoDate}`,
        });
      }
    }
  }

  // 3. Morning daily summary (90-minute window to work nicely with Vercel daily cron too)
  if (prefs.morningSummaryEnabled) {
    const target = timeToMinutes(prefs.morningSummaryTime);
    const elapsed = zoned.minutesOfDay - target;
    if (elapsed >= 0 && elapsed <= 90) {
      const todayLabel = `${DAY_FULL_LABELS[zoned.dayOfWeek]} (${formatShortDateIso(zoned.isoDate)})`;
      if (todayOccs.length === 0) {
        due.push({
          dedupeKey: `summary:morning:${zoned.isoDate}`,
          kind: "morning_summary",
          title: `🥟 Chào buổi sáng — ${todayLabel}`,
          body: "Hôm nay bạn trống lịch cả ngày! Nghỉ ngơi thoải mái hoặc nhận thêm ca nhé.",
          url: "/",
          tag: `morning-${zoned.isoDate}`,
        });
      } else {
        const summary = buildDaySummaryLine(todayOccs);
        const first = todayOccs[0];
        const todayTimeline = buildDayTimeline(
          todayOccs.map((o) => o.event),
          state.settings
        );
        const freeMins = todayTimeline.reduce(
          (sum, item) => (item.type === "free" ? sum + item.durationMinutes : sum),
          0
        );
        due.push({
          dedupeKey: `summary:morning:${zoned.isoDate}`,
          kind: "morning_summary",
          title: `🥟 Lịch ${todayLabel}: ${summary}`,
          body: `Mở đầu lúc ${first.event.startTime} (${first.displayTitle}) • Còn rảnh ${formatDurationVi(freeMins)}.`,
          url: "/",
          tag: `morning-${zoned.isoDate}`,
        });
      }
    }
  }

  // 4. Evening tomorrow preview
  if (prefs.eveningSummaryEnabled) {
    const target = timeToMinutes(prefs.eveningSummaryTime);
    const elapsed = zoned.minutesOfDay - target;
    if (elapsed >= 0 && elapsed <= 45) {
      const tomorrowDow = getDayOfWeekFromIso(tomorrowIso);
      const tomorrowLabel = `${DAY_FULL_LABELS[tomorrowDow]} (${formatShortDateIso(tomorrowIso)})`;
      if (tomorrowOccs.length === 0) {
        due.push({
          dedupeKey: `summary:evening:${zoned.isoDate}`,
          kind: "evening_summary",
          title: `🌙 Lịch ngày mai — ${tomorrowLabel}`,
          body: "Ngày mai chưa có lịch nào. Ngủ ngon nhé!",
          url: "/",
          tag: `evening-${zoned.isoDate}`,
        });
      } else {
        const summary = buildDaySummaryLine(tomorrowOccs);
        const first = tomorrowOccs[0];
        due.push({
          dedupeKey: `summary:evening:${zoned.isoDate}`,
          kind: "evening_summary",
          title: `🌙 Ngày mai (${DAY_FULL_LABELS[tomorrowDow]}): ${summary}`,
          body: `Việc đầu tiên lúc ${first.event.startTime} — ${first.displayTitle}. Chuẩn bị sớm nhé!`,
          url: "/",
          tag: `evening-${zoned.isoDate}`,
        });
      }
    }
  }

  return { zoned, notifications: due };
}
