import { NextResponse } from "next/server";
import { generateScriptableWidgetCode } from "@/lib/scriptable-widget";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim() || url.host;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.trim();
  const proto = forwardedProto || url.protocol.replace(/:$/, "");
  const origin = `${proto}://${host}`;
  const download = url.searchParams.get("download") === "1";

  const script = generateScriptableWidgetCode(origin);

  const headers: Record<string, string> = {
    "Content-Type": "application/javascript; charset=utf-8",
    "Cache-Control": "no-store",
  };

  if (download) {
    headers["Content-Disposition"] =
      'attachment; filename="LichBanhBaoWidget.js"';
  }

  return new NextResponse(script, {
    status: 200,
    headers,
  });
}
