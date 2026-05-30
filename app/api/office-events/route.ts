import { NextRequest, NextResponse } from "next/server";
import {
  appendOfficeEvent,
  getOfficeEventLogPath,
  getOfficeEventSourcePaths,
  readOfficeEvents,
} from "@/lib/officeEventStore";
import { getOfficeConfigPath, loadOfficeConfig } from "@/lib/officeConfig";
import { OfficeEventValidationError, parseOfficeEventInput } from "@/lib/officeEvents";

function parseLimit(raw: string | null) {
  const parsed = Number(raw ?? "100");
  if (!Number.isFinite(parsed)) return 100;
  return Math.max(1, Math.min(Math.trunc(parsed), 500));
}

function officeEventWriteAuthorized(request: NextRequest) {
  const requiredToken = process.env.TELEGRAM_AGENT_OFFICE_EVENT_API_TOKEN;
  if (!requiredToken) return true;

  const authorization = request.headers.get("authorization")?.trim();
  if (!authorization?.startsWith("Bearer ")) return false;

  const providedToken = authorization.slice("Bearer ".length).trim();
  return providedToken.length > 0 && providedToken === requiredToken;
}

function officeEventDebugMetadataEnabled() {
  if (process.env.TELEGRAM_AGENT_OFFICE_EXPOSE_RUNTIME_METADATA === "true") return true;
  if (process.env.TELEGRAM_AGENT_OFFICE_EXPOSE_RUNTIME_METADATA === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export async function GET(request: NextRequest) {
  const since = request.nextUrl.searchParams.get("since") ?? undefined;
  const limit = parseLimit(request.nextUrl.searchParams.get("limit"));
  const events = await readOfficeEvents({ since, limit });

  if (!officeEventDebugMetadataEnabled()) {
    return NextResponse.json({ events });
  }

  const [sources, config] = await Promise.all([getOfficeEventSourcePaths(), loadOfficeConfig()]);
  return NextResponse.json({
    events,
    logPath: getOfficeEventLogPath(),
    configPath: getOfficeConfigPath(),
    sources,
    config,
  });
}

export async function POST(request: NextRequest) {
  if (!officeEventWriteAuthorized(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized office event writer." },
      { status: 401 },
    );
  }

  try {
    const body = parseOfficeEventInput(await request.json());
    const event = await appendOfficeEvent(body);
    return NextResponse.json({ ok: true, event }, { status: 201 });
  } catch (error) {
    if (error instanceof OfficeEventValidationError || error instanceof SyntaxError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    throw error;
  }
}
