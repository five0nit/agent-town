"use client";

import { useEffect, useState } from "react";
import {
  countSeatStatuses,
  deriveSeatStatusReferenceNowMs,
  formatSeatStatusLabel,
  getSeatStatusTone,
  type SeatStatusTone,
} from "@/lib/agentStatus";
import { signalFlagLabel } from "@/lib/agentSignals";
import type { SeatState } from "@/types/game";
import HudFlyout from "./HudFlyout";

function formatCompact(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value);
}

function formatContextSummary(seat: SeatState) {
  const used = seat.contextMetrics?.usedTokens;
  const max = seat.contextMetrics?.maxContextTokens;
  if (typeof used !== "number" || typeof max !== "number" || max <= 0) return null;
  return `ctx ${Math.round((used / max) * 100)}% · ${formatCompact(used)}/${formatCompact(max)}`;
}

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

function SeatSignals({ seat }: { seat: SeatState }) {
  if (!seat.signalFlags?.length) return null;
  return (
    <div className="hud-signal-badges">
      {seat.signalFlags.map((flag) => (
        <span
          key={`${seat.seatId}-${flag}`}
          className={`hud-signal-badge hud-signal-badge--${flag}`}
        >
          {signalFlagLabel(flag)}
        </span>
      ))}
    </div>
  );
}

function SeatGroup({ title, seats, nowMs }: { title: string; seats: SeatState[]; nowMs: number }) {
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
        const tone = getSeatStatusTone(seat, nowMs);
        const meta = statusMeta(seat);
        return (
          <div key={seat.seatId} className="hud-workers__item">
            <div className="hud-workers__top">
              <span className={`hud-status hud-status--${tone}`}>
                {formatSeatStatusLabel(seat, nowMs)}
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
            {formatContextSummary(seat) ? (
              <div className="hud-workers__meta">{formatContextSummary(seat)}</div>
            ) : null}
            <SeatSignals seat={seat} />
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
  onClose,
}: {
  seats: SeatState[];
  onOpenManager: () => void;
  onClose?: () => void;
}) {
  const [nowMs, setNowMs] = useState(() => deriveSeatStatusReferenceNowMs(seats));

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  const assigned = seats.filter((s) => s.assigned).length;
  const counts = countSeatStatuses(seats, nowMs);
  const agentSeats = seats.filter((s) => s.seatType === "agent");
  const workerSeats = seats.filter((s) => s.seatType !== "agent");

  return (
    <HudFlyout
      title="Agents"
      subtitle={`${assigned}/${seats.length} visible · ${counts.active} active · ${counts.stale} stale · ${counts.warning} warning · ${counts.error} error`}
      onClose={onClose}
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
          <StatusChip tone="stale" count={counts.stale} />
          <StatusChip tone="warning" count={counts.warning} />
          <StatusChip tone="error" count={counts.error} />
        </div>
        <SeatGroup title={`Agents (${agentSeats.length})`} seats={agentSeats} nowMs={nowMs} />
        <SeatGroup title={`Workers (${workerSeats.length})`} seats={workerSeats} nowMs={nowMs} />
      </div>
    </HudFlyout>
  );
}
