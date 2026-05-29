import { NextRequest, NextResponse } from "next/server";
import { appendOfficeEvent, getOfficeEventLogPath, readOfficeEvents } from "@/lib/officeEventStore";
import type { OfficeEventInput } from "@/lib/officeEvents";

export async function GET(request: NextRequest) {
  const since = request.nextUrl.searchParams.get("since") ?? undefined;
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "100");
  const events = await readOfficeEvents({ since, limit: Number.isFinite(limit) ? limit : 100 });
  return NextResponse.json({ events, logPath: getOfficeEventLogPath() });
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as OfficeEventInput;
  const event = await appendOfficeEvent(body);
  return NextResponse.json({ ok: true, event }, { status: 201 });
}
