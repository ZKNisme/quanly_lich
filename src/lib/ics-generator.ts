import { formatDurationVi, getDurationMinutes } from "@/lib/date-utils";
import { formatCurrencyVnd } from "@/lib/job-meta";
import {
  addDaysIso,
  DEFAULT_TIMEZONE,
  getResolvedEventsForIsoDate,
  getZonedNowParts,
} from "@/lib/notification-engine";
import type { EventCategory, PlannerState } from "@/types/schedule";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldIcsLine(line: string): string {
  // RFC 5545 recommends folding at 75 octets; fold conservatively by code points
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 74) return line;

  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const limit = chunks.length === 0 ? 74 : 73;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join("\r\n ");
}

function formatUtcTimestamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function formatLocalIcsDateTime(isoDate: string, timeHHmm: string): string {
  const [y, m, d] = isoDate.split("-");
  const [hh, mm] = timeHHmm.split(":");
  const safeHour = hh === "24" ? "23" : hh.padStart(2, "0");
  const safeMin = hh === "24" ? "59" : (mm || "00").padStart(2, "0");
  return `${y}${m}${d}T${safeHour}${safeMin}00`;
}

export interface GenerateIcsOptions {
  categoryFilter?: EventCategory | "all";
  daysBack?: number;
  daysForward?: number;
  now?: Date;
}

export function generatePlannerIcs(
  state: PlannerState,
  options: GenerateIcsOptions = {}
): string {
  const now = options.now ?? new Date();
  const daysBack = options.daysBack ?? 14;
  const daysForward = options.daysForward ?? 60;
  const categoryFilter = options.categoryFilter ?? "all";

  const prefs = state.settings.notifications;
  const timezone = prefs?.timezone || DEFAULT_TIMEZONE;
  const zoned = getZonedNowParts(now, timezone);
  const dtStamp = formatUtcTimestamp(now);

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Lich Banh Bao//iPhone Schedule & Payroll//VI",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText("Lịch Bánh Bao")}`,
    `X-WR-CALDESC:${escapeIcsText("Lịch học, ca làm part-time và dự kiến lương đồng bộ từ Lịch Bánh Bao.")}`,
    `X-WR-TIMEZONE:${timezone}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
    "X-PUBLISHED-TTL:PT15M",
  ];

  // Emit VTIMEZONE block for Asia/Ho_Chi_Minh (fixed UTC+07:00, no DST)
  if (timezone === "Asia/Ho_Chi_Minh") {
    lines.push(
      "BEGIN:VTIMEZONE",
      "TZID:Asia/Ho_Chi_Minh",
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      "TZOFFSETFROM:+0700",
      "TZOFFSETTO:+0700",
      "TZNAME:+07",
      "END:STANDARD",
      "END:VTIMEZONE"
    );
  }

  const alarmMinutes =
    prefs?.enabled && prefs.remindBeforeMinutes.length > 0
      ? prefs.remindBeforeMinutes
      : [30];

  for (let delta = -daysBack; delta <= daysForward; delta++) {
    const isoDate = addDaysIso(zoned.isoDate, delta);
    const occurrences = getResolvedEventsForIsoDate(state, isoDate);

    for (const occ of occurrences) {
      if (categoryFilter !== "all" && occ.event.category !== categoryFilter) {
        continue;
      }

      const startIso = isoDate;
      const endIso =
        occ.isOvernight || occ.event.endTime === "24:00"
          ? addDaysIso(isoDate, 1)
          : isoDate;
      const endTimeNormalized =
        occ.event.endTime === "24:00" ? "00:00" : occ.event.endTime;

      const dtStart = formatLocalIcsDateTime(startIso, occ.event.startTime);
      const dtEnd = formatLocalIcsDateTime(endIso, endTimeNormalized);

      const emoji =
        occ.event.category === "work"
          ? "💼"
          : occ.event.category === "study"
            ? "📚"
            : "🌟";
      const summary = `${emoji} ${occ.displayTitle}`;

      const durationMins = getDurationMinutes(
        occ.event.startTime,
        occ.event.endTime,
        occ.isOvernight
      );
      const descParts: string[] = [
        `Thời lượng: ${formatDurationVi(durationMins)}`,
      ];
      if (occ.event.category === "work" && occ.payAmount !== null) {
        descParts.push(
          `${occ.isCompleted ? "Thực nhận (đã chốt)" : "Lương dự kiến"}: ${formatCurrencyVnd(occ.payAmount)}`
        );
      }
      if (occ.event.note) {
        descParts.push(`Ghi chú: ${occ.event.note}`);
      }
      descParts.push("Nguồn: Lịch Bánh Bao");

      const categoryTag =
        occ.event.category === "work"
          ? "Ca làm"
          : occ.event.category === "study"
            ? "Lịch học"
            : "Cá nhân";

      lines.push(
        "BEGIN:VEVENT",
        `UID:${occ.originalEvent.id}-${isoDate}@lich-banh-bao.app`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART;TZID=${timezone}:${dtStart}`,
        `DTEND;TZID=${timezone}:${dtEnd}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
        `CATEGORIES:${escapeIcsText(categoryTag)}`
      );

      if (occ.event.note) {
        lines.push(`LOCATION:${escapeIcsText(occ.event.note)}`);
      }

      const shouldAddAlarms =
        !prefs || (prefs.enabled && prefs.categories[occ.event.category]);
      if (shouldAddAlarms) {
        for (const mins of alarmMinutes) {
          const trigger = mins === 0 ? "PT0M" : `-PT${mins}M`;
          lines.push(
            "BEGIN:VALARM",
            "ACTION:DISPLAY",
            `DESCRIPTION:${escapeIcsText(summary)}`,
            `TRIGGER:${trigger}`,
            "END:VALARM"
          );
        }
      }

      lines.push("END:VEVENT");
    }
  }

  lines.push("END:VCALENDAR");

  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
