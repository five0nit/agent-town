import type { SeatState } from "@/types/game";

export type OfficeEventKind =
  | "telegram_message"
  | "telegram_mention"
  | "telegram_handoff"
  | "agent_status"
  | "agent_waiting"
  | "agent_idle"
  | "agent_warning"
  | "agent_error";

export type OfficeEventStatus = "active" | "idle" | "waiting" | "warning" | "error";

export interface OfficeEvent {
  id: string;
  ts: string;
  kind: OfficeEventKind;
  status: OfficeEventStatus;
  source: string;
  seatId?: string;
  rosterKey?: string;
  actorLabel?: string;
  telegramBot?: string;
  profile?: string;
  lane?: string;
  chatLabel?: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

export interface OfficeEventInput extends Partial<OfficeEvent> {
  kind: OfficeEventKind;
  status?: OfficeEventStatus;
}

function statusForKind(kind: OfficeEventKind): OfficeEventStatus {
  switch (kind) {
    case "telegram_message":
    case "telegram_mention":
    case "telegram_handoff":
      return "active";
    case "agent_waiting":
      return "waiting";
    case "agent_warning":
      return "warning";
    case "agent_error":
      return "error";
    case "agent_idle":
      return "idle";
    case "agent_status":
    default:
      return "idle";
  }
}

export function normalizeOfficeEvent(input: OfficeEventInput): OfficeEvent {
  const ts = input.ts ?? new Date().toISOString();
  const identity =
    input.rosterKey ?? input.profile ?? input.telegramBot ?? input.actorLabel ?? "unknown";
  return {
    id: input.id ?? `office_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ts,
    kind: input.kind,
    status: input.status ?? statusForKind(input.kind),
    source: input.source ?? "manual",
    seatId: input.seatId,
    rosterKey: input.rosterKey,
    actorLabel: input.actorLabel,
    telegramBot: input.telegramBot,
    profile: input.profile,
    lane: input.lane,
    chatLabel: input.chatLabel,
    message: input.message ?? `${input.kind} · ${identity}`,
    metadata: input.metadata,
  };
}

export function resolveSeatForOfficeEvent(
  seats: SeatState[],
  event: OfficeEvent,
): SeatState | undefined {
  if (event.seatId) {
    const bySeatId = seats.find((seat) => seat.seatId === event.seatId);
    if (bySeatId) return bySeatId;
  }

  return seats.find((seat) => {
    const agent = seat.agentConfig;
    if (!agent) return false;
    return (
      (event.rosterKey && agent.rosterKey === event.rosterKey) ||
      (event.telegramBot && agent.telegramBot === event.telegramBot) ||
      (event.profile && agent.profile === event.profile) ||
      (event.actorLabel && seat.label.toLowerCase() === event.actorLabel.toLowerCase())
    );
  });
}

export function officeEventToSeatPatch(event: OfficeEvent) {
  const status =
    event.status === "active"
      ? "running"
      : event.status === "error"
        ? "failed"
        : event.status === "waiting" || event.status === "warning"
          ? "returning"
          : "empty";

  return {
    status,
    taskSnippet: officeEventToSnippet(event),
    runId: `office-event:${event.id}`,
    startedAt: event.ts,
  } as const;
}

export function officeEventToSnippet(event: OfficeEvent) {
  const parts = [event.chatLabel, event.message].filter(Boolean);
  return parts.join(" · ").slice(0, 140) || `${event.kind} update`;
}

export function officeEventToBubble(event: OfficeEvent) {
  if (event.kind === "telegram_mention") return `@ ping · ${event.message ?? "mentioned"}`;
  if (event.kind === "telegram_handoff") return `↪ handoff · ${event.message ?? "handoff"}`;
  if (event.kind === "agent_error") return `⚠ ${event.message ?? "error"}`;
  if (event.kind === "agent_waiting") return `… ${event.message ?? "waiting"}`;
  return event.message ?? `${event.kind} update`;
}

export function officeEventToEmote(event: OfficeEvent) {
  switch (event.status) {
    case "active":
      return event.kind === "telegram_mention" || event.kind === "telegram_handoff"
        ? "emote:alert"
        : "emote:dots";
    case "waiting":
      return "emote:thinking";
    case "warning":
      return "emote:confused";
    case "error":
      return "emote:fail";
    case "idle":
    default:
      return null;
  }
}
