import { NextResponse } from "next/server";
import { DEFAULT_TELEGRAM_ROSTER } from "@/lib/telegramRoster";

export async function GET() {
  return NextResponse.json({ roster: DEFAULT_TELEGRAM_ROSTER });
}
