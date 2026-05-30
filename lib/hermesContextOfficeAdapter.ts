import { promises as fs } from "node:fs";
import path from "node:path";
import { findTelegramRosterEntry } from "./telegramRoster";
import { normalizeOfficeEvent, type OfficeEvent } from "./officeEvents";
import { loadOfficeConfig } from "./officeConfig";

const PRECHECK_RE =
  /^(\S+\s+\S+)\s+\S+\s+\[([^\]]+)\].*Preflight compression:\s*~([\d,]+)\s+tokens.*\(model\s+([^,]+),\s+ctx\s+([\d,]+)\)/;
const COMPRESS_RE =
  /^(\S+\s+\S+)\s+\S+\s+\[([^\]]+)\].*context compression started:\s*session=(\S+)\s+messages=(\d+)\s+tokens=~([\d,]+)\s+model=(\S+)/;
const RUNTIME_SMALL_RE =
  /^(\S+\s+\S+)\s+WARNING\s+\[([^\]]+)\].*runtime context too small.*model=([^\s]+).*runtime_context=([\d,]+).*estimated_request_tokens=([\d,]+)/;
const API_CALL_RE =
  /^(\S+\s+\S+)\s+\S+\s+\[([^\]]+)\]\s+agent\.conversation_loop:\s+API call\s+#(\d+):\s+model=([^\s]+)\s+provider=([^\s]+)\s+in=([\d,]+)\s+out=([\d,]+)\s+total=([\d,]+)\s+latency=([\d.]+s)(?:\s+cache=([\d,]+)\/([\d,]+)\s+\((\d+)%\))?/;
const TOOL_COMPLETED_RE =
  /^(\S+\s+\S+)\s+\S+\s+.*agent\.tool_executor:\s+tool\s+([^\s]+)\s+completed\s+\(([^)]*)\)/;

function parseNumber(raw?: string) {
  if (!raw) return undefined;
  const value = Number(raw.replace(/,/g, ""));
  return Number.isFinite(value) ? value : undefined;
}

function parseLogTs(raw?: string) {
  if (!raw) return undefined;
  const isoish = raw.replace(",", ".").replace(" ", "T");
  const parsed = Date.parse(`${isoish}Z`);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
}

function getAgentLogPath(hermesProfile?: string, explicitPath?: string) {
  if (explicitPath) return explicitPath;
  if (!hermesProfile || hermesProfile === "default")
    return path.join(process.env.HOME ?? "", ".hermes/logs/agent.log");
  return path.join(process.env.HOME ?? "", `.hermes/profiles/${hermesProfile}/logs/agent.log`);
}

export async function readHermesContextOfficeEvents(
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
        if (!source.agentLogPath && !source.hermesProfile) return;
        const agentLogPath = getAgentLogPath(source.hermesProfile, source.agentLogPath);
        let raw: string;
        try {
          raw = await fs.readFile(agentLogPath, "utf8");
        } catch {
          return;
        }

        for (const [index, line] of raw.split(/\r?\n/).entries()) {
          if (!line) continue;

          const preflight = line.match(PRECHECK_RE);
          const compression = line.match(COMPRESS_RE);
          const runtimeSmall = line.match(RUNTIME_SMALL_RE);
          const apiCall = line.match(API_CALL_RE);
          const toolCompleted = line.match(TOOL_COMPLETED_RE);

          let ts: string | undefined;
          let sessionId: string | undefined;
          let model: string | undefined;
          let provider: string | undefined;
          let usedTokens: number | undefined;
          let maxContextTokens: number | undefined;
          let inputTokens: number | undefined;
          let outputTokens: number | undefined;
          let cachedInputTokens: number | undefined;
          let cacheWriteTokens: number | undefined;
          let cacheHitRatio: number | undefined;
          let messageCount: number | undefined;
          let activeMessage: string | undefined;
          let kind: "agent_context" | "agent_warning" | "agent_status" = "agent_context";
          let status: "idle" | "warning" | "active" = "idle";
          let contextOnly = true;

          if (preflight) {
            ts = parseLogTs(preflight[1]);
            sessionId = preflight[2];
            usedTokens = parseNumber(preflight[3]);
            model = preflight[4];
            maxContextTokens = parseNumber(preflight[5]);
          } else if (compression) {
            ts = parseLogTs(compression[1]);
            sessionId = compression[3] ?? compression[2];
            messageCount = parseNumber(compression[4]);
            usedTokens = parseNumber(compression[5]);
            model = compression[6];
          } else if (runtimeSmall) {
            ts = parseLogTs(runtimeSmall[1]);
            sessionId = runtimeSmall[2];
            model = runtimeSmall[3];
            maxContextTokens = parseNumber(runtimeSmall[4]);
            usedTokens = parseNumber(runtimeSmall[5]);
            kind = "agent_warning";
            status = "warning";
          } else if (apiCall) {
            ts = parseLogTs(apiCall[1]);
            sessionId = apiCall[2];
            model = apiCall[4];
            provider = apiCall[5];
            inputTokens = parseNumber(apiCall[6]);
            outputTokens = parseNumber(apiCall[7]);
            usedTokens = parseNumber(apiCall[8]);
            cachedInputTokens = parseNumber(apiCall[10]);
            cacheWriteTokens = parseNumber(apiCall[11]);
            cacheHitRatio = parseNumber(apiCall[12]);
            activeMessage = `API call #${apiCall[3]} · ${apiCall[4]} · ${apiCall[9]}`;
            kind = "agent_status";
            status = "active";
            contextOnly = false;
          } else if (toolCompleted) {
            ts = parseLogTs(toolCompleted[1]);
            activeMessage = `Tool ${toolCompleted[2]} completed${toolCompleted[3] ? ` · ${toolCompleted[3]}` : ""}`;
            kind = "agent_status";
            status = "active";
            contextOnly = false;
          } else {
            continue;
          }

          if (!ts) continue;
          if (options.since && ts < options.since) continue;

          const contextRatio =
            typeof usedTokens === "number" &&
            typeof maxContextTokens === "number" &&
            maxContextTokens > 0
              ? usedTokens / maxContextTokens
              : undefined;

          events.push(
            normalizeOfficeEvent({
              id: `hermes-context:${source.rosterKey}:${index}`,
              ts,
              kind,
              status,
              source: `hermes-context:${source.rosterKey}`,
              rosterKey: source.rosterKey,
              actorLabel: roster.label,
              telegramBot: roster.telegramBot,
              profile: roster.profile,
              lane: roster.lane,
              message:
                activeMessage ??
                (runtimeSmall
                  ? `${roster.label} context pressure`
                  : `${roster.label} context ${typeof contextRatio === "number" ? Math.round(contextRatio * 100) : "?"}%`),
              metadata: {
                contextOnly,
                usedTokens,
                maxContextTokens,
                contextRatio,
                model,
                provider,
                inputTokens,
                outputTokens,
                cachedInputTokens,
                cacheWriteTokens,
                cacheHitRatio: typeof cacheHitRatio === "number" ? cacheHitRatio / 100 : undefined,
                sessionId,
                messageCount,
                updatedAt: ts,
                logPath: agentLogPath,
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

export async function getHermesContextSourcePaths() {
  const config = await loadOfficeConfig();
  return Object.fromEntries(
    config.contextSources
      .filter((source) => source.enabled !== false)
      .filter((source) => Boolean(source.agentLogPath || source.hermesProfile))
      .map((source) => [
        `hermes-context:${source.rosterKey}`,
        getAgentLogPath(source.hermesProfile, source.agentLogPath),
      ]),
  );
}
