import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeOfficeEvent, type OfficeEvent, type OfficeEventInput } from "./officeEvents";

const OFFICE_EVENT_DIR =
  process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR ??
  path.join(os.homedir(), ".telegram-agent-office");
const OFFICE_EVENT_LOG = path.join(OFFICE_EVENT_DIR, "office-events.jsonl");

async function ensureLogDir() {
  await fs.mkdir(OFFICE_EVENT_DIR, { recursive: true });
}

export async function appendOfficeEvent(input: OfficeEventInput) {
  const event = normalizeOfficeEvent(input);
  await ensureLogDir();
  await fs.appendFile(OFFICE_EVENT_LOG, `${JSON.stringify(event)}\n`, "utf8");
  return event;
}

export async function readOfficeEvents(options: { since?: string; limit?: number } = {}) {
  const limit = Math.max(1, Math.min(options.limit ?? 100, 500));
  try {
    const raw = await fs.readFile(OFFICE_EVENT_LOG, "utf8");
    const events = raw
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line) as OfficeEvent;
        } catch {
          return null;
        }
      })
      .filter((event): event is OfficeEvent => Boolean(event))
      .filter((event) => (options.since ? event.ts > options.since : true));
    return events.slice(-limit);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return [];
    throw error;
  }
}

export function getOfficeEventLogPath() {
  return OFFICE_EVENT_LOG;
}
