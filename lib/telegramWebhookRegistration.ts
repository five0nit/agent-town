import {
  DEFAULT_TELEGRAM_ROSTER,
  findTelegramRosterEntry,
  type TelegramRosterEntry,
} from "./telegramRoster";

export interface RegistrationCliOptions {
  baseUrl: string;
  onlyRosterKeys?: string[];
  tokenEnvByRosterKey?: Record<string, string>;
  secretToken?: string;
}

export interface WebhookRegistrationPlanEntry {
  roster: TelegramRosterEntry;
  webhookUrl: string;
  tokenEnvName?: string;
  token: string;
  secretToken?: string;
}

export interface WebhookRegistrationSkipEntry {
  roster: TelegramRosterEntry;
  reason: string;
  attemptedEnvNames: string[];
}

export interface WebhookRegistrationPlan {
  baseUrl: string;
  entries: WebhookRegistrationPlanEntry[];
  skipped: WebhookRegistrationSkipEntry[];
}

export interface WebhookBaseUrlAssessment {
  baseUrl: string;
  warnings: string[];
  errors: string[];
  protocol: string;
  hostname: string;
}

function normalizeSegment(value?: string) {
  return value
    ?.trim()
    .replace(/^@/, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
}

function unique(values: Array<string | undefined>) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function isIpv4Hostname(hostname: string) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
}

function isLoopbackOrPrivateIpv4(hostname: string) {
  const parts = hostname.split(".").map((part) => Number(part));
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return false;
  }

  return (
    parts[0] === 10 ||
    parts[0] === 127 ||
    (parts[0] === 169 && parts[1] === 254) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168)
  );
}

function isLoopbackOrPrivateHostname(hostname: string) {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return true;
  if (normalized === "localhost" || normalized.endsWith(".localhost")) return true;
  if (normalized === "::1" || normalized === "[::1]") return true;
  if (normalized.endsWith(".local") || normalized.endsWith(".internal")) return true;
  if (isIpv4Hostname(normalized)) return isLoopbackOrPrivateIpv4(normalized);
  return false;
}

export function assessWebhookBaseUrl(baseUrl: string): WebhookBaseUrlAssessment {
  const trimmed = baseUrl.trim();
  if (!trimmed) {
    throw new Error("Base URL is required.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid base URL: ${baseUrl}`);
  }

  const warnings: string[] = [];
  const errors: string[] = [];
  const normalizedPathname = parsed.pathname.replace(/\/+$/, "") || "/";

  if (parsed.protocol !== "https:") {
    errors.push("Telegram webhooks require an https:// public base URL.");
  }

  if (normalizedPathname !== "/" || parsed.search || parsed.hash) {
    errors.push(
      "Base URL must be an origin only (scheme + host [+ port]) with no path, query, or hash.",
    );
  }

  if (isLoopbackOrPrivateHostname(parsed.hostname)) {
    warnings.push(
      "Base URL hostname looks local/private; Telegram will not reach localhost/LAN-only origins.",
    );
  }

  return {
    baseUrl: parsed.origin,
    warnings,
    errors,
    protocol: parsed.protocol,
    hostname: parsed.hostname,
  };
}

export function tokenEnvCandidatesForRoster(roster: TelegramRosterEntry) {
  const segments = unique([
    normalizeSegment(roster.key),
    normalizeSegment(roster.label),
    normalizeSegment(roster.profile),
    normalizeSegment(roster.telegramBot),
    ...(roster.aliases ?? []).map((alias) => normalizeSegment(alias)),
  ]);

  return unique(
    segments.flatMap((segment) => [
      `TELEGRAM_BOT_TOKEN_${segment}`,
      `TELEGRAM_TOKEN_${segment}`,
      `BOT_TOKEN_${segment}`,
    ]),
  );
}

export function webhookUrlForRoster(baseUrl: string, rosterKey: string) {
  const assessment = assessWebhookBaseUrl(baseUrl);
  return `${assessment.baseUrl}/api/telegram-webhook/${encodeURIComponent(rosterKey)}`;
}

export function resolveRosterSelection(values?: string[]) {
  if (!values?.length) {
    return [...DEFAULT_TELEGRAM_ROSTER];
  }

  const picked = values
    .map((value) => findTelegramRosterEntry(value))
    .filter(
      (entry, index, all): entry is TelegramRosterEntry =>
        Boolean(entry) && all.indexOf(entry) === index,
    );

  const missing = values.filter((value) => !findTelegramRosterEntry(value));
  if (missing.length) {
    throw new Error(`Unknown roster keys: ${missing.join(", ")}`);
  }

  return picked;
}

export function buildWebhookRegistrationPlan(
  options: RegistrationCliOptions,
  env: Record<string, string | undefined> = process.env,
): WebhookRegistrationPlan {
  const baseUrlAssessment = assessWebhookBaseUrl(options.baseUrl);
  const rosters = resolveRosterSelection(options.onlyRosterKeys);
  const entries: WebhookRegistrationPlanEntry[] = [];
  const skipped: WebhookRegistrationSkipEntry[] = [];

  for (const roster of rosters) {
    const explicitEnvName = options.tokenEnvByRosterKey?.[roster.key];
    const attemptedEnvNames = explicitEnvName
      ? [explicitEnvName]
      : tokenEnvCandidatesForRoster(roster);
    const resolvedEnvName = attemptedEnvNames.find((name) => {
      const value = env[name];
      return typeof value === "string" && value.trim().length > 0;
    });
    const token = resolvedEnvName ? env[resolvedEnvName]?.trim() : "";

    if (!token) {
      skipped.push({
        roster,
        reason: explicitEnvName
          ? `Missing token env ${explicitEnvName}.`
          : "No token env found for roster.",
        attemptedEnvNames,
      });
      continue;
    }

    entries.push({
      roster,
      webhookUrl: webhookUrlForRoster(baseUrlAssessment.baseUrl, roster.key),
      token,
      tokenEnvName: resolvedEnvName,
      secretToken: options.secretToken,
    });
  }

  return {
    baseUrl: baseUrlAssessment.baseUrl,
    entries,
    skipped,
  };
}
