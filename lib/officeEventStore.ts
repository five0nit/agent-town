import { promises as fs } from "node:fs";
import { normalizeOfficeEvent, type OfficeEvent, type OfficeEventInput } from "./officeEvents";
import {
  getHermesContextSourcePaths,
  readHermesContextOfficeEvents,
} from "./hermesContextOfficeAdapter";
import {
  getHermesGatewaySourcePaths,
  readHermesGatewayOfficeEvents,
} from "./hermesGatewayOfficeAdapter";
import { getOfficeRuntimeDir, getOfficeRuntimePath } from "./officeRuntime";
import { getTeamSyncOfficeSourcePaths, readTeamSyncOfficeEvents } from "./teamSyncOfficeAdapter";

function sortAndDedupeEvents(events: OfficeEvent[], limit: number) {
  const deduped = new Map<string, OfficeEvent>();

  for (const event of events.sort((left, right) => left.ts.localeCompare(right.ts))) {
    deduped.set(event.id, event);
  }

  return [...deduped.values()].slice(-limit);
}

async function ensureLogDir() {
  await fs.mkdir(getOfficeRuntimeDir(), { recursive: true });
}

export async function appendOfficeEvent(input: OfficeEventInput) {
  const event = normalizeOfficeEvent(input);
  await ensureLogDir();
  await fs.appendFile(getOfficeEventLogPath(), `${JSON.stringify(event)}\n`, "utf8");
  return event;
}

export async function readOfficeEvents(options: { since?: string; limit?: number } = {}) {
  const limit = Math.max(1, Math.min(options.limit ?? 100, 500));
  try {
    const [raw, teamSyncEvents, hermesContextEvents, hermesGatewayEvents] = await Promise.all([
      fs.readFile(getOfficeEventLogPath(), "utf8"),
      readTeamSyncOfficeEvents(options),
      readHermesContextOfficeEvents(options),
      readHermesGatewayOfficeEvents(options),
    ]);
    const manualEvents = raw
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
      .filter((event) => (options.since ? event.ts >= options.since : true));
    return sortAndDedupeEvents(
      [...manualEvents, ...teamSyncEvents, ...hermesContextEvents, ...hermesGatewayEvents],
      limit,
    );
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      const [teamSyncEvents, hermesContextEvents, hermesGatewayEvents] = await Promise.all([
        readTeamSyncOfficeEvents(options),
        readHermesContextOfficeEvents(options),
        readHermesGatewayOfficeEvents(options),
      ]);
      return sortAndDedupeEvents(
        [...teamSyncEvents, ...hermesContextEvents, ...hermesGatewayEvents],
        limit,
      );
    }
    throw error;
  }
}

export function getOfficeEventLogPath() {
  return getOfficeRuntimePath("office-events.jsonl");
}

export async function getOfficeEventSourcePaths() {
  return {
    manual: getOfficeEventLogPath(),
    ...getTeamSyncOfficeSourcePaths(),
    ...(await getHermesContextSourcePaths()),
    ...(await getHermesGatewaySourcePaths()),
  };
}
