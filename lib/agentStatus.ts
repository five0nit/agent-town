import type { SeatState } from "@/types/game";

export type SeatStatusTone = "active" | "idle" | "stale" | "warning" | "error" | "vacant";

const ACTIVE_WINDOW_MS = 60_000;
const STALE_WINDOW_MS = 5 * 60_000;

function parseIsoMs(value?: string) {
  if (!value) return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function seatLastActivityMs(seat: SeatState) {
  return (
    parseIsoMs(seat.lastActivityAt) ??
    parseIsoMs(seat.contextMetrics?.updatedAt) ??
    parseIsoMs(seat.startedAt)
  );
}

export function deriveSeatStatusReferenceNowMs(seats: SeatState[]) {
  let latest = 0;
  for (const seat of seats) {
    const candidate = seatLastActivityMs(seat);
    if (typeof candidate === "number") latest = Math.max(latest, candidate);
  }
  return latest;
}

function elapsedLabel(elapsedMs: number) {
  const seconds = Math.max(1, Math.floor(elapsedMs / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

function formatClockTime(timestamp: string) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  return new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Australia/Melbourne",
  }).format(date);
}

export function agentIdentity(seat: SeatState) {
  const agent = seat.agentConfig;
  if (!agent) return undefined;
  return [agent.telegramBot, agent.profile, agent.lane].filter(Boolean).join(" · ") || undefined;
}

export function getSeatStatusTone(seat: SeatState, now = Date.now()): SeatStatusTone {
  if (!seat.assigned) return "vacant";
  if (seat.status === "failed") return "error";
  if (seat.status === "returning" || seat.signalFlags?.length) return "warning";

  const lastActivityMs = seatLastActivityMs(seat);
  if (seat.status === "running") {
    if (typeof lastActivityMs === "number" && now - lastActivityMs >= STALE_WINDOW_MS)
      return "stale";
    return "active";
  }

  if (typeof lastActivityMs !== "number") return "idle";

  const elapsedMs = now - lastActivityMs;
  if (elapsedMs <= ACTIVE_WINDOW_MS) return "active";
  if (elapsedMs >= STALE_WINDOW_MS) return "stale";
  return "idle";
}

export function formatSeatStatusLabel(seat: SeatState, now = Date.now()): string {
  const tone = getSeatStatusTone(seat, now);
  if (tone === "vacant") return "vacant";
  if (tone === "warning") return "warning";
  if (tone === "stale") return "stale";
  return tone;
}

export function countSeatStatuses(seats: SeatState[], now = Date.now()) {
  const counts = { active: 0, idle: 0, stale: 0, warning: 0, error: 0, vacant: 0 };
  for (const seat of seats) {
    counts[getSeatStatusTone(seat, now)] += 1;
  }
  return counts;
}

export function formatContextSummary(seat: SeatState) {
  const metrics = seat.contextMetrics;
  if (!metrics) return undefined;

  const parts: string[] = [];
  if (
    typeof metrics.usedTokens === "number" &&
    typeof metrics.maxContextTokens === "number" &&
    metrics.maxContextTokens > 0
  ) {
    parts.push(`Context ${Math.round((metrics.usedTokens / metrics.maxContextTokens) * 100)}%`);
  }
  if (metrics.model) parts.push(metrics.model);
  if (metrics.provider) parts.push(metrics.provider);
  return parts.join(" · ") || undefined;
}

export function formatLastActionSummary(seat: SeatState) {
  const timestamp = seat.lastActivityAt ?? seat.contextMetrics?.updatedAt ?? seat.startedAt;
  if (!timestamp) return undefined;
  return `Last action: ${formatClockTime(timestamp)}`;
}

export function formatActivityCounterLabel(seat: SeatState, now = Date.now()) {
  const lastActivityMs = seatLastActivityMs(seat);
  if (typeof lastActivityMs !== "number") return undefined;

  const label = elapsedLabel(Math.max(0, now - lastActivityMs));
  const tone = getSeatStatusTone(seat, now);
  if (tone === "active") return `Active for ${label}`;
  if (tone === "stale") return `Stale for ${label}`;
  if (tone === "warning") return `Warning for ${label}`;
  if (tone === "error") return `Error for ${label}`;
  return `Idle for ${label}`;
}
