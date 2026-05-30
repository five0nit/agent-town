import { NextRequest, NextResponse } from "next/server";
import { appendOfficeEvent } from "@/lib/officeEventStore";
import {
  officeEventsFromTelegramWebhook,
  TelegramWebhookValidationError,
} from "@/lib/telegramWebhookOfficeAdapter";
import { findTelegramRosterEntry } from "@/lib/telegramRoster";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function configuredTelegramWebhookSecret() {
  const secret = process.env.TELEGRAM_AGENT_OFFICE_TELEGRAM_WEBHOOK_SECRET?.trim();
  if (secret) return secret;
  return process.env.NODE_ENV === "production" ? null : undefined;
}

function telegramWebhookAuthorized(request: NextRequest) {
  const requiredSecret = configuredTelegramWebhookSecret();
  if (requiredSecret === undefined) return true;
  if (requiredSecret === null) return false;
  return request.headers.get("x-telegram-bot-api-secret-token") === requiredSecret;
}

async function resolveRosterResponse(context: { params: Promise<{ rosterKey: string }> }) {
  const { rosterKey } = await context.params;
  const roster = findTelegramRosterEntry(rosterKey);
  if (!roster) {
    return {
      roster: null,
      response: NextResponse.json(
        { ok: false, error: `Unknown Telegram roster key: ${rosterKey}.` },
        { status: 404 },
      ),
    };
  }

  if (configuredTelegramWebhookSecret() === null) {
    return {
      roster,
      response: NextResponse.json(
        {
          ok: false,
          error:
            "Missing TELEGRAM_AGENT_OFFICE_TELEGRAM_WEBHOOK_SECRET for production webhook ingress.",
        },
        { status: 503 },
      ),
    };
  }

  return { roster, response: null };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ rosterKey: string }> },
) {
  const resolved = await resolveRosterResponse(context);
  if (resolved.response) {
    return resolved.response;
  }

  return NextResponse.json({
    ok: true,
    ready: true,
    ingress: "telegram-webhook",
    rosterKey: resolved.roster.key,
  });
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ rosterKey: string }> },
) {
  const response = await GET(request, context);
  return new NextResponse(null, {
    status: response.status,
    headers: response.headers,
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ rosterKey: string }> },
) {
  const resolved = await resolveRosterResponse(context);
  if (resolved.response) {
    return resolved.response;
  }

  if (!telegramWebhookAuthorized(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized Telegram webhook." },
      { status: 401 },
    );
  }

  const { roster } = resolved;

  try {
    const body = await request.json();
    const events = officeEventsFromTelegramWebhook(body, roster);
    if (!events.length) {
      return NextResponse.json({ ok: true, ignored: true, reason: "unsupported_or_empty_update" });
    }

    const appended = await Promise.all(events.map((event) => appendOfficeEvent(event)));
    return NextResponse.json({ ok: true, ignored: false, events: appended }, { status: 201 });
  } catch (error) {
    if (error instanceof TelegramWebhookValidationError || error instanceof SyntaxError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    throw error;
  }
}
