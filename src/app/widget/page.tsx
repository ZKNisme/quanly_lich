import type { Metadata } from "next";
import { WidgetGlanceView } from "@/components/WidgetGlanceView";
import { getWorkspaceFromDb } from "@/lib/db";
import { buildWidgetSnapshot } from "@/lib/notification-engine";
import { createSamplePlannerState } from "@/lib/sample-data";
import { validateAndParseState } from "@/lib/storage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tiện ích hôm nay — Lịch Bánh Bao",
  description: "Chế độ xem nhanh lịch trình hôm nay và thu nhập tuần.",
};

export default async function WidgetPage() {
  let state = createSamplePlannerState();

  try {
    const dbRes = await getWorkspaceFromDb("default");
    if (dbRes.exists && dbRes.data) {
      const parsed = validateAndParseState(JSON.stringify(dbRes.data));
      if (parsed.ok) {
        state = parsed.state;
      }
    }
  } catch {
    // Fallback cleanly if DB is temporarily unreachable
  }

  const initialSnapshot = buildWidgetSnapshot(state, new Date());
  return <WidgetGlanceView initialSnapshot={initialSnapshot} />;
}
