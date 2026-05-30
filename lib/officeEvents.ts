import type { SeatState } from "@/types/game";

export type OfficeEventKind =
  | "telegram_message"
  | "telegram_direct_message"
  | "telegram_command"
  | "telegram_callback"
  | "telegram_mention"
  | "telegram_handoff"
  | "agent_context"
  | "agent_status"
  | "agent_waiting"
  | "agent_idle"
  | "agent_warning"
  | "agent_error";

export type OfficeEventStatus = "active" | "idle" | "waiting" | "warning" | "error";

const OFFICE_EVENT_KIND_LABELS: Record<OfficeEventKind, string> = {
  telegram_message: "Telegram message",
  telegram_direct_message: "Telegram DM",
  telegram_command: "Telegram command",
  telegram_callback: "Telegram button",
  telegram_mention: "Telegram mention",
  telegram_handoff: "Telegram handoff",
  agent_context: "Context update",
  agent_status: "Activity update",
  agent_waiting: "Waiting",
  agent_idle: "Idle",
  agent_warning: "Warning",
  agent_error: "Error",
};

export const OFFICE_EVENT_KINDS = [
  "telegram_message",
  "telegram_direct_message",
  "telegram_command",
  "telegram_callback",
  "telegram_mention",
  "telegram_handoff",
  "agent_context",
  "agent_status",
  "agent_waiting",
  "agent_idle",
  "agent_warning",
  "agent_error",
] as const satisfies readonly OfficeEventKind[];

export const OFFICE_EVENT_STATUSES = [
  "active",
  "idle",
  "waiting",
  "warning",
  "error",
] as const satisfies readonly OfficeEventStatus[];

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

export class OfficeEventValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfficeEventValidationError";
  }
}

function isOfficeEventKind(value: unknown): value is OfficeEventKind {
  return typeof value === "string" && OFFICE_EVENT_KINDS.includes(value as OfficeEventKind);
}

function isOfficeEventStatus(value: unknown): value is OfficeEventStatus {
  return typeof value === "string" && OFFICE_EVENT_STATUSES.includes(value as OfficeEventStatus);
}

function optionalString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function optionalMetadata(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function parseOfficeEventInput(raw: unknown): OfficeEventInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new OfficeEventValidationError("Office event body must be a JSON object.");
  }

  const input = raw as Partial<OfficeEventInput>;

  if (!isOfficeEventKind(input.kind)) {
    throw new OfficeEventValidationError(
      `Office event kind must be one of: ${OFFICE_EVENT_KINDS.join(", ")}.`,
    );
  }

  if (input.status !== undefined && !isOfficeEventStatus(input.status)) {
    throw new OfficeEventValidationError(
      `Office event status must be one of: ${OFFICE_EVENT_STATUSES.join(", ")}.`,
    );
  }

  return {
    kind: input.kind,
    status: input.status,
    id: optionalString(input.id),
    ts: optionalString(input.ts),
    source: optionalString(input.source),
    seatId: optionalString(input.seatId),
    rosterKey: optionalString(input.rosterKey),
    actorLabel: optionalString(input.actorLabel),
    telegramBot: optionalString(input.telegramBot),
    profile: optionalString(input.profile),
    lane: optionalString(input.lane),
    chatLabel: optionalString(input.chatLabel),
    message: optionalString(input.message),
    metadata: optionalMetadata(input.metadata),
  };
}

function statusForKind(kind: OfficeEventKind): OfficeEventStatus {
  switch (kind) {
    case "telegram_message":
    case "telegram_direct_message":
    case "telegram_command":
    case "telegram_callback":
    case "telegram_mention":
    case "telegram_handoff":
      return "active";
    case "agent_waiting":
      return "waiting";
    case "agent_warning":
      return "warning";
    case "agent_error":
      return "error";
    case "agent_context":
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
  if (event.kind === "agent_context" || event.metadata?.contextOnly === true) {
    return {
      status: undefined,
      taskSnippet: undefined,
      runId: undefined,
      startedAt: undefined,
    } as const;
  }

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
  if (event.kind === "agent_context") return `ctx · ${event.message ?? "context update"}`;
  if (event.kind === "telegram_direct_message") return `dm · ${event.message ?? "direct message"}`;
  if (event.kind === "telegram_command") return `⌘ cmd · ${event.message ?? "command"}`;
  if (event.kind === "telegram_callback") return `⏺ tap · ${event.message ?? "button"}`;
  if (event.kind === "telegram_mention") return `@ ping · ${event.message ?? "mentioned"}`;
  if (event.kind === "telegram_handoff") return `↪ handoff · ${event.message ?? "handoff"}`;
  if (event.kind === "agent_error") return `⚠ ${event.message ?? "error"}`;
  if (event.kind === "agent_waiting") return `… ${event.message ?? "waiting"}`;
  return event.message ?? `${event.kind} update`;
}

export function officeEventToEmote(event: OfficeEvent) {
  switch (event.status) {
    case "active":
      return event.kind === "telegram_mention" ||
        event.kind === "telegram_handoff" ||
        event.kind === "telegram_direct_message" ||
        event.kind === "telegram_command" ||
        event.kind === "telegram_callback"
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

export function officeEventActorLabel(event: OfficeEvent) {
  return (
    event.actorLabel ??
    event.rosterKey ??
    event.telegramBot ??
    event.profile ??
    event.seatId ??
    "Agent"
  );
}

export function officeEventKindLabel(kind: OfficeEventKind) {
  return OFFICE_EVENT_KIND_LABELS[kind] ?? kind.replaceAll("_", " ");
}

export function officeEventSourceLabel(event: OfficeEvent) {
  if (event.source === "manual") return "Manual";
  if (event.source.startsWith("hermes-gateway:")) return "Telegram gateway";
  if (event.source.startsWith("hermes-context:")) return "Hermes context";
  if (event.source.startsWith("team-sync:")) return "Team sync";
  return event.source;
}

export function officeEventHeadline(event: OfficeEvent) {
  return `${officeEventActorLabel(event)} · ${officeEventKindLabel(event.kind)}`;
}

export function officeEventMeta(event: OfficeEvent) {
  return [
    officeEventSourceLabel(event),
    event.chatLabel,
    event.profile,
    event.telegramBot,
    event.rosterKey,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function officeEventDetail(event: OfficeEvent) {
  return event.message || event.chatLabel || event.status || officeEventKindLabel(event.kind);
}
