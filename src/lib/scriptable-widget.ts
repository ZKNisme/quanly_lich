/**
 * Generates a ready-to-run iOS Scriptable widget script tailored to Lịch Bánh Bao.
 * Supports Small, Medium, Large Home Screen widgets + Lock Screen accessoryRectangular.
 */
export function generateScriptableWidgetCode(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");

  return `// ============================================================
// 🥟 LỊCH BÁNH BAO — iPhone Home Screen & Lock Screen Widget
// Dùng với app miễn phí "Scriptable" trên App Store
// Tự động đồng bộ lịch học, ca làm & lương từ Neon DB
// ============================================================

const APP_URL = "${cleanBase}";
const API_URL = APP_URL + "/api/widget";

const COLORS = {
  bgTop: new Color("#F6FAD9"),
  bgBottom: new Color("#E5F2D4"),
  card: new Color("#FFFDF9"),
  border: new Color("#FED7AA", 0.7),
  ink: new Color("#231F20"),
  muted: new Color("#6B635E"),
  orange: new Color("#FF7A00"),
  orangeSoft: new Color("#FFF1E0"),
  green: new Color("#276723"),
  greenSoft: new Color("#ECF7E4"),
  sky: new Color("#0369A1"),
  rose: new Color("#BE123C"),
};

function fmtVndCompact(amount) {
  if (!amount || amount <= 0) return "0đ";
  if (amount >= 1000000) {
    const m = (amount / 1000000).toFixed(1).replace(/\\.0$/, "");
    return m + "tr";
  }
  return Math.round(amount / 1000) + "k";
}

function fmtMins(mins) {
  if (mins == null) return "";
  const m = Math.max(0, Math.round(mins));
  if (m < 60) return m + "p";
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? h + "g" : h + "g " + r + "p";
}

function catColor(cat) {
  if (cat === "work") return COLORS.orange;
  if (cat === "study") return COLORS.sky;
  return COLORS.rose;
}

function catEmoji(cat) {
  if (cat === "work") return "💼";
  if (cat === "study") return "📚";
  return "🌟";
}

async function fetchData() {
  const fm = FileManager.local();
  const cachePath = fm.joinPath(fm.cacheDirectory(), "lich-banh-bao-widget.json");
  try {
    const req = new Request(API_URL);
    req.timeoutInterval = 10;
    const data = await req.loadJSON();
    fm.writeString(cachePath, JSON.stringify(data));
    return { data, offline: false };
  } catch (e) {
    if (fm.fileExists(cachePath)) {
      return { data: JSON.parse(fm.readString(cachePath)), offline: true };
    }
    return { data: null, offline: true };
  }
}

function applyBg(widget) {
  const grad = new LinearGradient();
  grad.locations = [0, 1];
  grad.colors = [COLORS.bgTop, COLORS.bgBottom];
  widget.backgroundGradient = grad;
}

function renderAccessory(data) {
  const w = new ListWidget();
  w.url = APP_URL;
  const focus = data.currentEvent || data.nextEvent;
  const top = w.addText("🥟 Lịch Bánh Bao • " + data.todayShortDate);
  top.font = Font.boldSystemFont(11);
  top.lineLimit = 1;

  if (focus) {
    const line1 = w.addText(
      catEmoji(focus.category) + " " + focus.startTime + " " + focus.displayTitle
    );
    line1.font = Font.semiboldSystemFont(12);
    line1.lineLimit = 1;
    const sub =
      focus.status === "now"
        ? "Đang diễn ra • còn " + fmtMins(focus.remainingMinutes)
        : (focus.isTomorrow ? "Ngày mai • " : "Sau ") +
          fmtMins(focus.startsInMinutes);
    const line2 = w.addText(sub);
    line2.font = Font.systemFont(10);
    line2.textOpacity = 0.75;
    line2.lineLimit = 1;
  } else {
    const empty = w.addText("Trống lịch • Tuần: " + fmtVndCompact(data.income.weekTotal));
    empty.font = Font.systemFont(11);
    empty.lineLimit = 2;
  }
  return w;
}

function renderSmall(data, offline) {
  const w = new ListWidget();
  applyBg(w);
  w.url = APP_URL;
  w.setPadding(12, 12, 12, 12);

  // Header
  const header = w.addStack();
  header.centerAlignContent();
  const title = header.addText("🥟 " + data.todayFullLabel);
  title.font = Font.boldSystemFont(11);
  title.textColor = COLORS.ink;
  title.lineLimit = 1;
  header.addSpacer();
  const dateTag = header.addText(data.todayShortDate);
  dateTag.font = Font.boldSystemFont(10);
  dateTag.textColor = COLORS.orange;

  w.addSpacer(8);

  const focus = data.currentEvent || data.nextEvent;
  if (focus) {
    const badge = w.addStack();
    badge.backgroundColor = focus.status === "now" ? COLORS.orange : COLORS.greenSoft;
    badge.cornerRadius = 6;
    badge.setPadding(2, 6, 2, 6);
    const badgeText = badge.addText(
      focus.status === "now"
        ? "ĐANG DIỄN RA"
        : focus.isTomorrow
          ? "NGÀY MAI"
          : "SẮP TỚI • " + fmtMins(focus.startsInMinutes)
    );
    badgeText.font = Font.boldSystemFont(9);
    badgeText.textColor = focus.status === "now" ? Color.white() : COLORS.green;

    w.addSpacer(5);

    const name = w.addText(focus.displayTitle);
    name.font = Font.heavySystemFont(14);
    name.textColor = COLORS.ink;
    name.lineLimit = 2;

    const time = w.addText(
      focus.startTime + " - " + focus.endTime + (focus.isOvernight ? " (+1)" : "")
    );
    time.font = Font.mediumMonospacedSystemFont(11);
    time.textColor = catColor(focus.category);
  } else {
    const free = w.addText("Hôm nay trống lịch 🎉");
    free.font = Font.boldSystemFont(13);
    free.textColor = COLORS.green;
    const sub = w.addText("Nghỉ ngơi hoặc nhận thêm ca nhé!");
    sub.font = Font.systemFont(10);
    sub.textColor = COLORS.muted;
  }

  w.addSpacer();

  // Footer income pill
  const footer = w.addStack();
  footer.backgroundColor = COLORS.card;
  footer.cornerRadius = 10;
  footer.setPadding(5, 8, 5, 8);
  footer.centerAlignContent();
  const incLabel = footer.addText("Tuần");
  incLabel.font = Font.semiboldSystemFont(10);
  incLabel.textColor = COLORS.muted;
  footer.addSpacer();
  const incVal = footer.addText(
    fmtVndCompact(data.income.weekTotal) + (offline ? " •" : "")
  );
  incVal.font = Font.boldSystemFont(11);
  incVal.textColor = COLORS.ink;

  return w;
}

function renderMediumOrLarge(data, offline, isLarge) {
  const w = new ListWidget();
  applyBg(w);
  w.url = APP_URL;
  w.setPadding(12, 14, 12, 14);

  // Header Row
  const header = w.addStack();
  header.centerAlignContent();
  const left = header.addText(
    "🥟 " + data.todayFullLabel + " (" + data.todayShortDate + ")"
  );
  left.font = Font.heavySystemFont(13);
  left.textColor = COLORS.ink;
  header.addSpacer();

  const pill = header.addStack();
  pill.backgroundColor = COLORS.greenSoft;
  pill.cornerRadius = 8;
  pill.setPadding(3, 7, 3, 7);
  const pillTxt = pill.addText(
    "Tuần: " + fmtVndCompact(data.income.weekTotal) + " • " + data.income.monthPercent + "%"
  );
  pillTxt.font = Font.boldSystemFont(10);
  pillTxt.textColor = COLORS.green;

  w.addSpacer(8);

  const showingTomorrow =
    data.todayEvents.length === 0 ||
    data.todayEvents.every((e) => e.status === "past");
  const list = showingTomorrow ? data.tomorrowEvents : data.todayEvents;
  const maxRows = isLarge ? 6 : 3;

  if (showingTomorrow && list.length > 0) {
    const tag = w.addText("Hôm nay đã xong • Lịch ngày mai:");
    tag.font = Font.boldSystemFont(10);
    tag.textColor = COLORS.orange;
    w.addSpacer(4);
  }

  if (list.length === 0) {
    const box = w.addStack();
    box.backgroundColor = COLORS.card;
    box.cornerRadius = 12;
    box.setPadding(12, 12, 12, 12);
    const txt = box.addText(
      showingTomorrow
        ? "🎉 Hôm nay đã xong & ngày mai cũng trống lịch!"
        : "🎉 Hôm nay trống lịch — Rảnh " + fmtMins(data.todayFreeMinutes)
    );
    txt.font = Font.semiboldSystemFont(12);
    txt.textColor = COLORS.ink;
  } else {
    const visible = list.slice(0, maxRows);
    for (let i = 0; i < visible.length; i++) {
      const ev = visible[i];
      const row = w.addStack();
      row.backgroundColor = ev.status === "now" ? COLORS.orangeSoft : COLORS.card;
      row.cornerRadius = 10;
      row.setPadding(5, 8, 5, 8);
      row.centerAlignContent();

      const bar = row.addText("▍");
      bar.font = Font.boldSystemFont(13);
      bar.textColor = catColor(ev.category);

      const time = row.addText(ev.startTime + "–" + ev.endTime);
      time.font = Font.boldMonospacedSystemFont(10);
      time.textColor = ev.status === "past" ? COLORS.muted : COLORS.ink;

      row.addSpacer(6);

      const title = row.addText(ev.displayTitle);
      title.font = Font.boldSystemFont(11);
      title.textColor = ev.status === "past" ? COLORS.muted : COLORS.ink;
      title.lineLimit = 1;

      row.addSpacer();

      if (ev.status === "now") {
        const live = row.addText("LIVE");
        live.font = Font.heavySystemFont(9);
        live.textColor = COLORS.orange;
      } else if (ev.payAmount) {
        const pay = row.addText(fmtVndCompact(ev.payAmount));
        pay.font = Font.boldSystemFont(10);
        pay.textColor = COLORS.green;
      }

      if (i < visible.length - 1) w.addSpacer(4);
    }

    if (list.length > maxRows) {
      w.addSpacer(3);
      const more = w.addText("+ còn " + (list.length - maxRows) + " lịch nữa...");
      more.font = Font.semiboldSystemFont(9.5);
      more.textColor = COLORS.muted;
    }
  }

  w.addSpacer();

  const foot = w.addStack();
  foot.centerAlignContent();
  const goalTxt = foot.addText(
    "Tháng: " +
      fmtVndCompact(data.income.monthTotal) +
      " / " +
      fmtVndCompact(data.income.monthGoal)
  );
  goalTxt.font = Font.semiboldSystemFont(10);
  goalTxt.textColor = COLORS.muted;
  foot.addSpacer();
  const syncTxt = foot.addText(
    (offline ? "Offline • " : "Cập nhật ") + data.nowTime
  );
  syncTxt.font = Font.mediumSystemFont(9.5);
  syncTxt.textColor = COLORS.muted;

  return w;
}

const { data, offline } = await fetchData();
let widget;

if (!data) {
  widget = new ListWidget();
  applyBg(widget);
  widget.url = APP_URL;
  const err = widget.addText("🥟 Lịch Bánh Bao\\nChạm để mở app");
  err.font = Font.boldSystemFont(13);
  err.textColor = COLORS.ink;
} else if (config.widgetFamily === "accessoryRectangular") {
  widget = renderAccessory(data);
} else if (config.widgetFamily === "small") {
  widget = renderSmall(data, offline);
} else if (config.widgetFamily === "large") {
  widget = renderMediumOrLarge(data, offline, true);
} else {
  widget = renderMediumOrLarge(data, offline, false);
}

// Refresh every ~15 minutes
widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
`;
}
