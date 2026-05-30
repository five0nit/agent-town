import { promises as fs } from "node:fs";
import path from "node:path";
import { findTelegramRosterEntry } from "./telegramRoster";
import { normalizeOfficeEvent, type OfficeEvent } from "./officeEvents";
import { loadOfficeConfig } from "./officeConfig";

const INBOUND_RE =
  /^(\S+\s+\S+)\s+\S+\s+gateway\.run:\s+inbound message:\s+platform=telegram user=(.+?) chat=(\S+) msg='(.*)'$/;
const RESPONSE_READY_RE =
  /^(\S+\s+\S+)\s+\S+\s+gateway\.run:\s+response ready:\s+platform=telegram chat=(\S+) time=([\d.]+)s api_calls=(\d+) response=(\d+) chars/;
const MAX_GATEWAY_LINES = 4_000;

function parseLogTs(raw?: string) {
  if (!raw) return undefined;
  const isoish = raw.replace(",", ".").replace(" ", "T");
  const parsed = Date.parse(`${isoish}Z`);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
}

function parseNumber(raw?: string) {
  if (!raw) return undefined;
  const parsed = Number(raw.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function offsetIsoTimestamp(timestamp: string, offsetMs: number) {
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return timestamp;
  return new Date(parsed + offsetMs).toISOString();
}

function truncate(text: string, max = 80) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function getGatewayLogPath(hermesProfile?: string, explicitPath?: string) {
  if (explicitPath) return explicitPath;
  if (!hermesProfile || hermesProfile === "default")
    return path.join(process.env.HOME ?? "", ".hermes/logs/gateway.log");
  return path.join(process.env.HOME ?? "", `.hermes/profiles/${hermesProfile}/logs/gateway.log`);
}

async function readRecentLines(filePath: string) {
  const raw = await fs.readFile(filePath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  const startIndex = Math.max(0, lines.length - MAX_GATEWAY_LINES);
  return {
    startIndex,
    lines: lines.slice(startIndex),
  };
}

export async function readHermesGatewayOfficeEvents(
  options: { since?: string; limit?: number } = {},
) {
  const config = await loadOfficeConfig();
  const events: OfficeEvent[] = [];

  await Promise.all(
    config.contextSources
      .filter((source) => source.enabled !== false)
      .map(async (source) => {
        const roster = findTelegramRosterEntry(source.rosterKey);
        if (!roster) return;
        if (!source.gatewayLogPath && !source.hermesProfile) return;

        const gatewayLogPath = getGatewayLogPath(source.hermesProfile, source.gatewayLogPath);
        let recent: Awaited<ReturnType<typeof readRecentLines>>;
        try {
          recent = await readRecentLines(gatewayLogPath);
        } catch {
          return;
        }

        const lastChatLabelById = new Map<string, string>();

        for (const [relativeIndex, line] of recent.lines.entries()) {
          const absoluteIndex = recent.startIndex + relativeIndex;
          const inbound = line.match(INBOUND_RE);
          const responseReady = line.match(RESPONSE_READY_RE);

          if (inbound) {
            const ts = parseLogTs(inbound[1]);
            const chatLabel = inbound[2]?.trim() || `chat ${inbound[3]}`;
            lastChatLabelById.set(inbound[3], chatLabel);
            if (!ts || (options.since && ts < options.since)) continue;

            const preview = truncate(inbound[4] || "(empty message)");
            const sourceKey = `hermes-gateway:${source.rosterKey}`;
            events.push(
              normalizeOfficeEvent({
                id: `${sourceKey}:in:${absoluteIndex}`,
                ts,
                kind: "telegram_message",
                status: "active",
                source: sourceKey,
                rosterKey: source.rosterKey,
                actorLabel: roster.label,
                telegramBot: roster.telegramBot,
                profile: roster.profile,
                lane: roster.lane,
                chatLabel,
                message: `Inbox · ${preview}`,
                metadata: {
                  direction: "inbound",
                  chatId: inbound[3],
                  telegramUser: inbound[2],
                  preview,
                  updatedAt: ts,
                  logPath: gatewayLogPath,
                },
              }),
            );
            events.push(
              normalizeOfficeEvent({
                id: `${sourceKey}:thinking:${absoluteIndex}`,
                ts: offsetIsoTimestamp(ts, 1_000),
                kind: "agent_waiting",
                status: "waiting",
                source: sourceKey,
                rosterKey: source.rosterKey,
                actorLabel: roster.label,
                telegramBot: roster.telegramBot,
                profile: roster.profile,
                lane: roster.lane,
                chatLabel,
                message: `Thinking · ${preview}`,
                metadata: {
                  direction: "inbound",
                  chatId: inbound[3],
                  telegramUser: inbound[2],
                  preview,
                  updatedAt: ts,
                  logPath: gatewayLogPath,
                  derivedFrom: `${sourceKey}:in:${absoluteIndex}`,
                },
              }),
            );
            continue;
          }

          if (!responseReady) continue;

          const ts = parseLogTs(responseReady[1]);
          if (!ts || (options.since && ts < options.since)) continue;

          const latencySeconds = parseNumber(responseReady[3]);
          const apiCalls = parseNumber(responseReady[4]);
          const responseChars = parseNumber(responseReady[5]);
          const chatId = responseReady[2];
          events.push(
            normalizeOfficeEvent({
              id: `hermes-gateway:${source.rosterKey}:out:${absoluteIndex}`,
              ts,
              kind: "telegram_message",
              status: "active",
              source: `hermes-gateway:${source.rosterKey}`,
              rosterKey: source.rosterKey,
              actorLabel: roster.label,
              telegramBot: roster.telegramBot,
              profile: roster.profile,
              lane: roster.lane,
              chatLabel: lastChatLabelById.get(chatId) ?? `chat ${chatId}`,
              message: `Reply ready · ${latencySeconds ?? "?"}s · ${apiCalls ?? "?"} call${apiCalls === 1 ? "" : "s"} · ${responseChars ?? "?"} chars`,
              metadata: {
                direction: "outbound",
                chatId,
                latencySeconds,
                apiCalls,
                responseChars,
                updatedAt: ts,
                logPath: gatewayLogPath,
              },
            }),
          );
        }
      }),
  );

  return events
    .sort((left, right) => left.ts.localeCompare(right.ts))
    .slice(-(options.limit ?? 100));
}

export async function getHermesGatewaySourcePaths() {
  const config = await loadOfficeConfig();
  return Object.fromEntries(
    config.contextSources
      .filter((source) => source.enabled !== false)
      .filter((source) => Boolean(source.gatewayLogPath || source.hermesProfile))
      .map((source) => [
        `hermes-gateway:${source.rosterKey}`,
        getGatewayLogPath(source.hermesProfile, source.gatewayLogPath),
      ]),
  );
}
