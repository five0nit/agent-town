import type { ConnectionStatus, SeatState } from "@/types/game";
import { countSeatStatuses, deriveSeatStatusReferenceNowMs } from "@/lib/agentStatus";
import { STATUS_LABELS, formatModelLabel } from "@/lib/constants";

export type ConnectionDotTone = "green" | "yellow" | "red";

function seatHasTelemetry(seat: SeatState) {
  return Boolean(
    seat.lastActivityAt ||
    seat.contextMetrics?.updatedAt ||
    seat.startedAt ||
    seat.runId ||
    seat.taskSnippet ||
    seat.signalFlags?.length ||
    seat.status !== "empty",
  );
}

export function getHudConnectionIndicator(
  connection: ConnectionStatus,
  seats: SeatState[],
  hasManualGateway: boolean,
  now?: number,
) {
  const referenceNow = now ?? (deriveSeatStatusReferenceNowMs(seats) || Date.now());
  if (connection === "connected") return { label: STATUS_LABELS.connected, dot: "green" as const };
  if (connection === "connecting")
    return { label: STATUS_LABELS.connecting, dot: "yellow" as const };

  if (!hasManualGateway) {
    const assignedSeats = seats.filter((seat) => seat.assigned);
    const telemetrySeats = assignedSeats.filter(seatHasTelemetry);
    const counts = countSeatStatuses(telemetrySeats, referenceNow);
    const activeCount = counts.active + counts.warning;
    const degraded = counts.warning > 0 || counts.stale > 0 || counts.error > 0;

    if (telemetrySeats.length > 0) {
      return {
        label: degraded
          ? `LAN degraded · ${activeCount}/${assignedSeats.length} active`
          : `LAN online · ${activeCount}/${assignedSeats.length} active`,
        dot: (degraded ? "yellow" : "green") as ConnectionDotTone,
      };
    }
  }

  return {
    label: STATUS_LABELS[connection],
    dot: "red" as const,
  };
}

export function getConnectionPanelSubtitle(
  connection: ConnectionStatus,
  seats: SeatState[],
  hasManualGateway: boolean,
) {
  if (hasManualGateway) return `${STATUS_LABELS[connection]} gateway link`;

  const indicator = getHudConnectionIndicator(connection, seats, hasManualGateway);
  if (indicator.label === STATUS_LABELS.disconnected) {
    return "No live gateway or Telegram telemetry yet";
  }

  return `${indicator.label} from local Telegram/team-sync telemetry`;
}

export function getBottomBarModelLabel(
  model: string | undefined,
  seats: SeatState[],
  now?: number,
) {
  if (model) return formatModelLabel(model);

  const assignedSeats = seats.filter((seat) => seat.assigned);
  if (!assignedSeats.length) return "No model yet";

  const referenceNow = now ?? (deriveSeatStatusReferenceNowMs(assignedSeats) || Date.now());
  const counts = countSeatStatuses(assignedSeats, referenceNow);
  const activeCount = counts.active + counts.warning;
  return `Telegram office · ${activeCount}/${assignedSeats.length} active`;
}
