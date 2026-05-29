"use client";

import {
  countSeatStatuses,
  formatSeatStatusLabel,
  getSeatStatusTone,
  type SeatStatusTone,
} from "@/lib/agentStatus";
import type { SeatState } from "@/types/game";
import HudFlyout from "./HudFlyout";

function statusMeta(seat: SeatState) {
  return [seat.agentConfig?.telegramBot, seat.agentConfig?.lane, seat.agentConfig?.profile]
    .filter(Boolean)
    .join(" · ");
}

function StatusChip({ tone, count }: { tone: SeatStatusTone; count: number }) {
  return (
    <span className={`hud-status hud-status--${tone}`}>
      {tone} {count}
    </span>
  );
}

function SeatGroup({ title, seats }: { title: string; seats: SeatState[] }) {
  if (seats.length === 0) return null;
  return (
    <div style={{ marginBottom: 8 }}>
      <div
        style={{
          fontSize: 7,
          color: "var(--pixel-muted)",
          textTransform: "uppercase",
          letterSpacing: 1,
          marginBottom: 6,
        }}
      >
        {title}
      </div>
      {seats.map((seat) => {
        const tone = getSeatStatusTone(seat);
        const meta = statusMeta(seat);
        return (
          <div key={seat.seatId} className="hud-workers__item">
            <div className="hud-workers__top">
              <span className={`hud-status hud-status--${tone}`}>
                {formatSeatStatusLabel(seat)}
              </span>
              <span>
                {seat.assigned ? seat.label : "Vacant Seat"}
                {seat.seatType === "agent" && seat.agentConfig?.agentId && (
                  <span style={{ fontSize: 7, color: "var(--pixel-accent)", marginLeft: 6 }}>
                    [{seat.agentConfig.agentId}]
                  </span>
                )}
              </span>
            </div>
            {meta ? <div className="hud-workers__meta">{meta}</div> : null}
            <div className="hud-workers__task">
              {seat.assigned
                ? (seat.taskSnippet ??
                  `${seat.roleTitle ?? (seat.seatType === "agent" ? "Agent" : "Worker")} waiting for the next update`)
                : "Assign a crew member to this seat"}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function WorkerPanel({
  seats,
  onOpenManager,
}: {
  seats: SeatState[];
  onOpenManager: () => void;
}) {
  const assigned = seats.filter((s) => s.assigned).length;
  const counts = countSeatStatuses(seats);
  const agentSeats = seats.filter((s) => s.seatType === "agent");
  const workerSeats = seats.filter((s) => s.seatType !== "agent");

  return (
    <HudFlyout
      title="Agents"
      subtitle={`${assigned}/${seats.length} visible · ${counts.active} active · ${counts.warning} warning · ${counts.error} error`}
      headerAction={
        <button
          type="button"
          className="pixel-button pixel-button--primary"
          style={{ fontSize: 7, padding: "4px 8px" }}
          onClick={onOpenManager}
        >
          Manage Seats
        </button>
      }
    >
      <div className="hud-workers">
        <div className="hud-workers__summary">
          <StatusChip tone="active" count={counts.active} />
          <StatusChip tone="idle" count={counts.idle} />
          <StatusChip tone="warning" count={counts.warning} />
          <StatusChip tone="error" count={counts.error} />
        </div>
        <SeatGroup title={`Agents (${agentSeats.length})`} seats={agentSeats} />
        <SeatGroup title={`Workers (${workerSeats.length})`} seats={workerSeats} />
      </div>
    </HudFlyout>
  );
}
