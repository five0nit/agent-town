#!/usr/bin/env tsx

import { createRequire } from "node:module";
import type {
  WebhookBaseUrlAssessment,
  WebhookRegistrationPlanEntry,
} from "../lib/telegramWebhookRegistration";

const require = createRequire(import.meta.url);
const { buildWebhookRegistrationPlan, assessWebhookBaseUrl } =
  require("../lib/telegramWebhookRegistration") as typeof import("../lib/telegramWebhookRegistration");

interface ParsedArgs {
  baseUrl?: string;
  apply: boolean;
  verify: boolean;
  onlyRosterKeys: string[];
  secret?: string;
  secretEnvName?: string;
  tokenEnvByRosterKey: Record<string, string>;
  dropPendingUpdates?: boolean;
  allowUnsafeBaseUrl?: boolean;
}

interface TelegramWebhookInfoResponse {
  ok?: boolean;
  result?: Record<string, unknown>;
  description?: string;
}

function printUsage() {
  console.log(`Usage:
  pnpm tsx scripts/register-telegram-webhooks.mts --base-url https://office.example.com
  pnpm tsx scripts/register-telegram-webhooks.mts --base-url https://office.example.com --apply
  pnpm tsx scripts/register-telegram-webhooks.mts --base-url https://office.example.com --verify

Options:
  --base-url <url>              Public base URL for this app. Falls back to TELEGRAM_AGENT_OFFICE_PUBLIC_BASE_URL.
  --only <roster[,roster...]>   Limit registration to specific roster keys/aliases. Repeatable.
  --token-env <roster=ENV>      Explicit token env for one roster key. Repeatable.
  --secret <value>              Secret sent to Telegram setWebhook.secret_token.
  --secret-env <ENV>            Env name for the secret token. Defaults to TELEGRAM_AGENT_OFFICE_TELEGRAM_WEBHOOK_SECRET.
  --apply                       Actually call Telegram setWebhook. Default is dry-run.
  --verify                      Call Telegram getWebhookInfo for each selected bot and compare against the planned URL.
  --drop-pending-updates        Pass drop_pending_updates=true to Telegram during apply.
  --allow-unsafe-base-url       Allow apply/verify to continue even when the base URL looks local/private.
  --help                        Show this help.
`);
}

function takeValue(argv: string[], index: number, flag: string) {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    apply: false,
    verify: false,
    onlyRosterKeys: [],
    tokenEnvByRosterKey: {},
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    switch (arg) {
      case "--base-url":
        parsed.baseUrl = takeValue(argv, index, arg);
        index += 1;
        break;
      case "--only": {
        const value = takeValue(argv, index, arg);
        parsed.onlyRosterKeys.push(
          ...value
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        );
        index += 1;
        break;
      }
      case "--token-env": {
        const value = takeValue(argv, index, arg);
        const splitAt = value.indexOf("=");
        if (splitAt <= 0 || splitAt === value.length - 1) {
          throw new Error("--token-env must look like rosterKey=ENV_NAME.");
        }
        parsed.tokenEnvByRosterKey[value.slice(0, splitAt)] = value.slice(splitAt + 1);
        index += 1;
        break;
      }
      case "--secret":
        parsed.secret = takeValue(argv, index, arg);
        index += 1;
        break;
      case "--secret-env":
        parsed.secretEnvName = takeValue(argv, index, arg);
        index += 1;
        break;
      case "--apply":
        parsed.apply = true;
        break;
      case "--verify":
        parsed.verify = true;
        break;
      case "--drop-pending-updates":
        parsed.dropPendingUpdates = true;
        break;
      case "--allow-unsafe-base-url":
        parsed.allowUnsafeBaseUrl = true;
        break;
      case "--help":
        printUsage();
        process.exit(0);
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return parsed;
}

function printBaseUrlAssessment(assessment: WebhookBaseUrlAssessment) {
  console.log(`Base URL: ${assessment.baseUrl}`);
  console.log(`Base host: ${assessment.hostname}`);
  console.log(`Base protocol: ${assessment.protocol}`);
  for (const error of assessment.errors) {
    console.log(`BASE URL ERROR: ${error}`);
  }
  for (const warning of assessment.warnings) {
    console.log(`BASE URL WARNING: ${warning}`);
  }
}

function enforceBaseUrlSafety(assessment: WebhookBaseUrlAssessment, allowUnsafeBaseUrl = false) {
  if (assessment.errors.length) {
    throw new Error(assessment.errors.join(" "));
  }

  if (assessment.warnings.length && !allowUnsafeBaseUrl) {
    throw new Error(`${assessment.warnings.join(" ")} Pass --allow-unsafe-base-url to override.`);
  }
}

async function telegramApi<T>(token: string, method: string, payload?: Record<string, unknown>) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: payload ? "POST" : "GET",
    headers: payload ? { "content-type": "application/json" } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });

  const json = (await response.json()) as TelegramWebhookInfoResponse;
  return {
    ok: response.ok && json.ok === true,
    status: response.status,
    body: json,
  };
}

async function registerWebhook(entry: WebhookRegistrationPlanEntry, dropPendingUpdates = false) {
  const payload: Record<string, unknown> = {
    url: entry.webhookUrl,
  };

  if (entry.secretToken) {
    payload.secret_token = entry.secretToken;
  }

  if (dropPendingUpdates) {
    payload.drop_pending_updates = true;
  }

  return telegramApi(entry.token, "setWebhook", payload);
}

async function getWebhookInfo(entry: WebhookRegistrationPlanEntry) {
  return telegramApi(entry.token, "getWebhookInfo");
}

function summarizeWebhookInfo(info: Record<string, unknown> | undefined, expectedUrl: string) {
  const actualUrl = typeof info?.url === "string" ? info.url : "";
  return {
    actualUrl: actualUrl || "(none)",
    matchesExpectedUrl: actualUrl === expectedUrl,
    pendingUpdateCount:
      typeof info?.pending_update_count === "number" ? info.pending_update_count : undefined,
    lastErrorDate: typeof info?.last_error_date === "number" ? info.last_error_date : undefined,
    lastErrorMessage:
      typeof info?.last_error_message === "string" ? info.last_error_message : undefined,
    maxConnections: typeof info?.max_connections === "number" ? info.max_connections : undefined,
  };
}

async function verifyWebhook(entry: WebhookRegistrationPlanEntry) {
  const result = await getWebhookInfo(entry);
  const info = result.body.result;
  const summary = summarizeWebhookInfo(info, entry.webhookUrl);

  console.log(`  verify: ${result.ok ? "ok" : "failed"} (HTTP ${result.status})`);
  if (!result.ok) {
    console.log(`  telegram: ${JSON.stringify(result.body)}`);
    return result.ok;
  }

  console.log(`  current webhook: ${summary.actualUrl}`);
  console.log(`  matches planned URL: ${summary.matchesExpectedUrl ? "yes" : "no"}`);
  if (summary.pendingUpdateCount !== undefined) {
    console.log(`  pending updates: ${summary.pendingUpdateCount}`);
  }
  if (summary.maxConnections !== undefined) {
    console.log(`  max connections: ${summary.maxConnections}`);
  }
  if (summary.lastErrorMessage || summary.lastErrorDate !== undefined) {
    console.log(
      `  last error: ${summary.lastErrorMessage ?? "(none)"}${summary.lastErrorDate !== undefined ? ` @ ${summary.lastErrorDate}` : ""}`,
    );
  }

  return result.ok && summary.matchesExpectedUrl;
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  const baseUrl = parsed.baseUrl ?? process.env.TELEGRAM_AGENT_OFFICE_PUBLIC_BASE_URL;
  if (!baseUrl) {
    throw new Error(
      "Missing base URL. Pass --base-url or set TELEGRAM_AGENT_OFFICE_PUBLIC_BASE_URL.",
    );
  }

  const assessment = assessWebhookBaseUrl(baseUrl);
  printBaseUrlAssessment(assessment);
  console.log(`Mode: ${parsed.apply ? "apply" : parsed.verify ? "verify" : "dry-run"}`);

  if (parsed.apply || parsed.verify) {
    enforceBaseUrlSafety(assessment, parsed.allowUnsafeBaseUrl);
  }

  const secretEnvName = parsed.secretEnvName ?? "TELEGRAM_AGENT_OFFICE_TELEGRAM_WEBHOOK_SECRET";
  const secret = parsed.secret ?? process.env[secretEnvName]?.trim();
  const plan = buildWebhookRegistrationPlan(
    {
      baseUrl: assessment.baseUrl,
      onlyRosterKeys: parsed.onlyRosterKeys,
      tokenEnvByRosterKey: parsed.tokenEnvByRosterKey,
      secretToken: secret || undefined,
    },
    process.env,
  );

  console.log(`Secret token: ${secret ? `set (${secretEnvName})` : "not set"}`);
  console.log("");

  for (const skipped of plan.skipped) {
    console.log(`SKIP ${skipped.roster.key} (${skipped.roster.label})`);
    console.log(`  reason: ${skipped.reason}`);
    if (skipped.attemptedEnvNames.length) {
      console.log(`  tried: ${skipped.attemptedEnvNames.join(", ")}`);
    }
  }

  if (plan.skipped.length && plan.entries.length) {
    console.log("");
  }

  if (!plan.entries.length) {
    console.log("No webhook registrations to process.");
    return;
  }

  let verificationFailures = 0;

  for (const entry of plan.entries) {
    console.log(`PLAN ${entry.roster.key} (${entry.roster.label})`);
    console.log(`  webhook: ${entry.webhookUrl}`);
    console.log(`  token env: ${entry.tokenEnvName ?? "manual"}`);
    console.log(`  secret: ${entry.secretToken ? "yes" : "no"}`);

    if (parsed.apply) {
      const result = await registerWebhook(entry, parsed.dropPendingUpdates);
      console.log(`  result: ${result.ok ? "ok" : "failed"} (HTTP ${result.status})`);
      console.log(`  telegram: ${JSON.stringify(result.body)}`);
      const verified = await verifyWebhook(entry);
      if (!verified) verificationFailures += 1;
      continue;
    }

    if (parsed.verify) {
      const verified = await verifyWebhook(entry);
      if (!verified) verificationFailures += 1;
    }
  }

  if (verificationFailures > 0) {
    throw new Error(
      `Webhook verification failed for ${verificationFailures} roster entr${verificationFailures === 1 ? "y" : "ies"}.`,
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
