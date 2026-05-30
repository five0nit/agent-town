import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { findTelegramRosterEntry, type TelegramRosterEntry } from "./telegramRoster";
import { normalizeOfficeEvent, type OfficeEvent, type OfficeEventStatus } from "./officeEvents";

const DEFAULT_TEAM_SYNC_DIR = path.join(
  os.homedir(),
  ".openclaw",
  "workspace",
  "automation",
  "team-sync",
);

const TEAM_SYNC_FILES = {
  activity: "activity_feed.jsonl",
  handoffs: "handoffs.jsonl",
  messages: "messages.jsonl",
} as const;

type RosterEntry = TelegramRosterEntry;

interface TeamSyncRecord {
  ts?: string;
  actor?: string;
  from?: string;
  to?: string;
  project?: string;
  category?: string;
  summary?: string;
  details?: unknown;
  text?: string;
  message?: string;
  priority?: string;
  status?: string;
  kind?: string;
  source?: string;
}

function teamSyncDir() {
  return process.env.TELEGRAM_AGENT_OFFICE_TEAM_SYNC_DIR ?? DEFAULT_TEAM_SYNC_DIR;
}

function findRosterMatch(value?: string): RosterEntry | undefined {
  return findTelegramRosterEntry(value);
}

function firstText(...values: Array<unknown>) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

function detailsNotes(details: unknown) {
  if (!details || typeof details !== "object") return undefined;
  const notes = (details as Record<string, unknown>).notes;
  return typeof notes === "string" && notes.trim() ? notes.trim() : undefined;
}

function normalizeSignalText(text: string) {
  return text
    .replace(/last[_ ]error\s*[=:]\s*none/gi, "")
    .replace(/non[- ]blocking/gi, "")
    .replace(/no fresh error-class matches/gi, "")
    .replace(/warning confirmed intentional/gi, "")
    .replace(/warnings? are non-fatal/gi, "")
    .trim();
}

function textLooksError(text: string) {
  const normalized = normalizeSignalText(text);
  return /\b(error|failed|failure|traceback|exception|dropped|timeout|timed out|crash|malformed)\b/i.test(
    normalized,
  );
}

function textLooksWarning(text: string) {
  const normalized = normalizeSignalText(text);
  return /\b(blocker|warn|warning|degraded|stuck|waiting|awaiting|hold|pending|fragmentation)\b/i.test(
    normalized,
  );
}

function activityEventStatus(record: TeamSyncRecord): OfficeEventStatus {
  const combined = [record.category, record.summary, detailsNotes(record.details)]
    .filter(Boolean)
    .join(" · ");
  if (textLooksError(combined)) return "error";
  if (record.category === "blocker" || textLooksWarning(combined)) return "warning";
  return "active";
}

function mapActivityRecord(record: TeamSyncRecord, id: string): OfficeEvent | null {
  const actor = findRosterMatch(record.actor);
  if (!actor) return null;

  const status = activityEventStatus(record);
  const kind =
    status === "error" ? "agent_error" : status === "warning" ? "agent_warning" : "agent_status";
  const message = [record.summary, detailsNotes(record.details)].filter(Boolean).join(" · ");

  return normalizeOfficeEvent({
    id,
    ts: record.ts,
    kind,
    status,
    source: "team-sync:activity",
    rosterKey: actor.key,
    actorLabel: actor.label,
    telegramBot: actor.telegramBot,
    profile: actor.profile,
    lane: actor.lane,
    chatLabel: record.project,
    message: message || `${record.category ?? "activity"} update`,
    metadata: {
      project: record.project,
      category: record.category,
      rawActor: record.actor,
    },
  });
}

function pickMessageActor(record: TeamSyncRecord) {
  const recipient = findRosterMatch(record.to);
  if (recipient) {
    return {
      actor: recipient,
      kind: record.kind === "handoff" ? "telegram_handoff" : "telegram_mention",
      textPrefix: record.from ? `from ${record.from}` : undefined,
    } as const;
  }

  const sender = findRosterMatch(record.from);
  if (sender) {
    return {
      actor: sender,
      kind: record.kind === "handoff" ? "telegram_handoff" : "telegram_message",
      textPrefix: record.to ? `to ${record.to}` : undefined,
    } as const;
  }

  return null;
}

function mapMailboxRecord(
  record: TeamSyncRecord,
  id: string,
  source: "messages" | "handoffs",
): OfficeEvent | null {
  const picked = pickMessageActor(record);
  if (!picked) return null;

  const body = firstText(record.text, record.message, record.summary, record.details);
  const prefix = picked.textPrefix;
  const message = [prefix, body].filter(Boolean).join(" · ");

  const fromRoster = findRosterMatch(record.from);
  const toRoster = findRosterMatch(record.to);

  return normalizeOfficeEvent({
    id,
    ts: record.ts,
    kind: picked.kind,
    source: `team-sync:${source}`,
    rosterKey: picked.actor.key,
    actorLabel: picked.actor.label,
    telegramBot: picked.actor.telegramBot,
    profile: picked.actor.profile,
    lane: picked.actor.lane,
    chatLabel: record.project ?? source,
    message: message || `${source} update`,
    metadata: {
      project: record.project,
      from: record.from,
      to: record.to,
      handoffFromRosterKey: fromRoster?.key,
      handoffToRosterKey: toRoster?.key,
      handoffFromLabel: fromRoster?.label,
      handoffToLabel: toRoster?.label,
      mailboxStatus: record.status,
      priority: record.priority,
    },
  });
}

async function readJsonlFile(filePath: string) {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return "";
    throw error;
  }
}

function parseJsonl(raw: string) {
  return raw
    .split(/\r?\n/)
    .map((line, index) => ({ line, index: index + 1 }))
    .filter(({ line }) => line.trim().length > 0)
    .map(({ line, index }) => {
      try {
        return { record: JSON.parse(line) as TeamSyncRecord, index };
      } catch {
        return null;
      }
    })
    .filter((entry): entry is { record: TeamSyncRecord; index: number } => Boolean(entry));
}

export async function readTeamSyncOfficeEvents(options: { since?: string; limit?: number } = {}) {
  const limit = Math.max(1, Math.min(options.limit ?? 100, 500));
  const baseDir = teamSyncDir();

  const [activityRaw, handoffsRaw, messagesRaw] = await Promise.all([
    readJsonlFile(path.join(baseDir, TEAM_SYNC_FILES.activity)),
    readJsonlFile(path.join(baseDir, TEAM_SYNC_FILES.handoffs)),
    readJsonlFile(path.join(baseDir, TEAM_SYNC_FILES.messages)),
  ]);

  const events: OfficeEvent[] = [];

  for (const { record, index } of parseJsonl(activityRaw)) {
    const event = mapActivityRecord(record, `team-sync:activity:${index}`);
    if (event) events.push(event);
  }

  for (const { record, index } of parseJsonl(handoffsRaw)) {
    const event = mapMailboxRecord(record, `team-sync:handoffs:${index}`, "handoffs");
    if (event) events.push(event);
  }

  for (const { record, index } of parseJsonl(messagesRaw)) {
    const event = mapMailboxRecord(record, `team-sync:messages:${index}`, "messages");
    if (event) events.push(event);
  }

  return events
    .filter((event) => (options.since ? event.ts >= options.since : true))
    .sort((left, right) => left.ts.localeCompare(right.ts))
    .slice(-limit);
}

export function getTeamSyncOfficeSourcePaths() {
  const baseDir = teamSyncDir();
  return {
    activity: path.join(baseDir, TEAM_SYNC_FILES.activity),
    handoffs: path.join(baseDir, TEAM_SYNC_FILES.handoffs),
    messages: path.join(baseDir, TEAM_SYNC_FILES.messages),
  };
}
