import type { AgentSignalFlag, SeatState, SessionMetrics } from "@/types/game";
import type { OfficeEvent } from "./officeEvents";
import { DEFAULT_OFFICE_THRESHOLDS, type OfficeThresholds } from "./officeConfigSchema";

function safeNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function normalizeThresholds(overrides?: Partial<OfficeThresholds>): OfficeThresholds {
  return {
    highContextRatio: overrides?.highContextRatio ?? DEFAULT_OFFICE_THRESHOLDS.highContextRatio,
    delayedStreamMs: overrides?.delayedStreamMs ?? DEFAULT_OFFICE_THRESHOLDS.delayedStreamMs,
    stuckProcessMs: overrides?.stuckProcessMs ?? DEFAULT_OFFICE_THRESHOLDS.stuckProcessMs,
  };
}

function extractContextRatio(event: OfficeEvent, thresholds: OfficeThresholds) {
  const metadata = event.metadata ?? {};
  const directRatio = safeNumber(metadata.contextRatio) ?? safeNumber(metadata.contextUsageRatio);
  if (typeof directRatio === "number") return directRatio <= 1 ? directRatio : directRatio / 100;

  const used = safeNumber(metadata.usedTokens) ?? safeNumber(metadata.contextUsedTokens);
  const max = safeNumber(metadata.maxContextTokens) ?? safeNumber(metadata.contextWindowTokens);
  if (typeof used === "number" && typeof max === "number" && max > 0) return used / max;

  const text = `${event.message ?? ""} ${JSON.stringify(metadata)}`;
  const percentMatch = text.match(/\bcontext\b[^\d]{0,16}(\d{2,3})%/i);
  if (percentMatch) return Number(percentMatch[1]) / 100;
  if (/\b(context|token)\b.*\b(high|near|almost|limit|max|full|overflow)\b/i.test(text)) {
    return thresholds.highContextRatio;
  }
  return undefined;
}

function extractDelayMs(event: OfficeEvent) {
  const metadata = event.metadata ?? {};
  return (
    safeNumber(metadata.delayMs) ??
    safeNumber(metadata.latencyMs) ??
    safeNumber(metadata.waitMs) ??
    safeNumber(metadata.streamGapMs)
  );
}

function extractProcessAgeMs(event: OfficeEvent) {
  const metadata = event.metadata ?? {};
  return (
    safeNumber(metadata.processAgeMs) ??
    safeNumber(metadata.elapsedMs) ??
    safeNumber(metadata.runAgeMs) ??
    safeNumber(metadata.taskAgeMs)
  );
}

function isLongTextWarning(event: OfficeEvent, pattern: RegExp) {
  const metadata = event.metadata ?? {};
  return pattern.test(`${event.message ?? ""} ${JSON.stringify(metadata)}`);
}

export function extractContextMetrics(event: OfficeEvent): SessionMetrics | undefined {
  const metadata = event.metadata ?? {};
  const usedTokens = safeNumber(metadata.usedTokens) ?? safeNumber(metadata.contextUsedTokens);
  const maxContextTokens =
    safeNumber(metadata.maxContextTokens) ?? safeNumber(metadata.contextWindowTokens);
  const inputTokens = safeNumber(metadata.inputTokens);
  const outputTokens = safeNumber(metadata.outputTokens);
  const cachedInputTokens =
    safeNumber(metadata.cachedInputTokens) ?? safeNumber(metadata.cacheInputTokens);
  const cacheWriteTokens = safeNumber(metadata.cacheWriteTokens);
  const cacheHitRatio =
    safeNumber(metadata.cacheHitRatio) ??
    safeNumber(metadata.promptCacheRatio) ??
    (typeof cachedInputTokens === "number" && typeof inputTokens === "number" && inputTokens > 0
      ? cachedInputTokens / inputTokens
      : undefined);
  const model = typeof metadata.model === "string" ? metadata.model : undefined;
  const provider = typeof metadata.provider === "string" ? metadata.provider : undefined;
  const updatedAt = typeof metadata.updatedAt === "string" ? metadata.updatedAt : event.ts;

  if (
    typeof usedTokens !== "number" &&
    typeof maxContextTokens !== "number" &&
    typeof inputTokens !== "number" &&
    typeof outputTokens !== "number" &&
    typeof cachedInputTokens !== "number" &&
    typeof cacheWriteTokens !== "number" &&
    typeof cacheHitRatio !== "number" &&
    !model &&
    !provider
  ) {
    return undefined;
  }

  return {
    usedTokens,
    maxContextTokens,
    inputTokens,
    outputTokens,
    cachedInputTokens,
    cacheWriteTokens,
    cacheHitRatio,
    fresh: true,
    model,
    provider,
    updatedAt,
  };
}

export function mergeSignalFlags(...groups: Array<AgentSignalFlag[] | undefined>) {
  return Array.from(new Set(groups.flatMap((group) => group ?? [])));
}

export function deriveFlagsFromOfficeEvent(
  event: OfficeEvent,
  thresholdsOverride?: Partial<OfficeThresholds>,
): AgentSignalFlag[] {
  const thresholds = normalizeThresholds(thresholdsOverride);
  const flags: AgentSignalFlag[] = [];

  if (
    event.kind === "telegram_direct_message" ||
    event.kind === "telegram_command" ||
    event.kind === "telegram_callback" ||
    event.kind === "telegram_mention" ||
    event.kind === "telegram_handoff" ||
    event.status === "warning" ||
    event.status === "error"
  ) {
    flags.push("alert");
  }

  const contextRatio = extractContextRatio(event, thresholds);
  if (typeof contextRatio === "number" && contextRatio >= thresholds.highContextRatio) {
    flags.push("high_context");
  }

  const delayMs = extractDelayMs(event);
  if (
    (typeof delayMs === "number" && delayMs >= thresholds.delayedStreamMs) ||
    isLongTextWarning(
      event,
      /\b(delay|delayed|lag|lagging|slow|stalled|stream gap|no delta|no reply yet)\b/i,
    )
  ) {
    flags.push("delayed_stream");
  }

  const processAgeMs = extractProcessAgeMs(event);
  if (
    (typeof processAgeMs === "number" && processAgeMs >= thresholds.stuckProcessMs) ||
    isLongTextWarning(
      event,
      /\b(stuck|hung|10m\+|10 min|10 minute|long-running|still processing)\b/i,
    )
  ) {
    flags.push("stuck_process");
  }

  return flags;
}

function parseIsoMs(value?: string) {
  if (!value) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : undefined;
}

export function deriveRuntimeFlags(
  seat: SeatState,
  now = Date.now(),
  thresholdsOverride?: Partial<OfficeThresholds>,
): AgentSignalFlag[] {
  const thresholds = normalizeThresholds(thresholdsOverride);
  const flags: AgentSignalFlag[] = [];
  const active = seat.status === "running" || seat.status === "returning";
  if (!active) return flags;

  const contextUsed = seat.contextMetrics?.usedTokens;
  const contextMax = seat.contextMetrics?.maxContextTokens;
  if (
    typeof contextUsed === "number" &&
    typeof contextMax === "number" &&
    contextMax > 0 &&
    contextUsed / contextMax >= thresholds.highContextRatio
  ) {
    flags.push("high_context");
  }

  const startedAtMs = parseIsoMs(seat.startedAt);
  if (typeof startedAtMs === "number" && now - startedAtMs >= thresholds.stuckProcessMs) {
    flags.push("stuck_process");
  }

  const lastActivityMs = parseIsoMs(seat.lastActivityAt) ?? startedAtMs;
  if (typeof lastActivityMs === "number" && now - lastActivityMs >= thresholds.delayedStreamMs) {
    flags.push("delayed_stream");
  }

  return flags;
}

export function signalFlagsEqual(
  left: AgentSignalFlag[] | undefined,
  right: AgentSignalFlag[] | undefined,
) {
  const a = [...(left ?? [])].sort();
  const b = [...(right ?? [])].sort();
  return a.length === b.length && a.every((flag, index) => flag === b[index]);
}

export function signalFlagLabel(flag: AgentSignalFlag) {
  switch (flag) {
    case "alert":
      return "alert";
    case "high_context":
      return "ctx";
    case "delayed_stream":
      return "lag";
    case "stuck_process":
      return "10m+";
    default:
      return flag;
  }
}

export function signalFlagsToEmote(flags: AgentSignalFlag[] | undefined) {
  if (!flags?.length) return null;
  if (flags.includes("stuck_process")) return "emote:angry";
  if (flags.includes("delayed_stream")) return "emote:thinking";
  if (flags.includes("high_context")) return "emote:confused";
  if (flags.includes("alert")) return "emote:alert";
  return null;
}
