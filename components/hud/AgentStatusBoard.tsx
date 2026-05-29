"use client";

import { countSeatStatuses, formatSeatStatusLabel, getSeatStatusTone } from "@/lib/agentStatus";
import type { SeatState } from "@/types/game";

function agentIdentity(seat: SeatState) {
  return [seat.agentConfig?.telegramBot, seat.agentConfig?.lane, seat.agentConfig?.profile]
    .filter(Boolean)
    .join(" · ");
}

export default function AgentStatusBoard({ seats }: { seats: SeatState[] }) {
  const visibleSeats = seats.filter((seat) => seat.assigned);
  const counts = countSeatStatuses(visibleSeats);

  return (
    <aside className="hud-status-board" aria-label="Agent status board">
      <div className="hud-status-board__header">
        <div>
          <div className="hud-status-board__title">Agent roster</div>
          <div className="hud-status-board__subtitle">
            {visibleSeats.length} visible agents · status-first MVP
          </div>
        </div>
        <div className="hud-status-board__chips">
          <span className="hud-status hud-status--active">active {counts.active}</span>
          <span className="hud-status hud-status--idle">idle {counts.idle}</span>
          <span className="hud-status hud-status--warning">warning {counts.warning}</span>
          <span className="hud-status hud-status--error">error {counts.error}</span>
        </div>
      </div>

      <div className="hud-status-board__list">
        {visibleSeats.map((seat) => {
          const tone = getSeatStatusTone(seat);
          return (
            <div className="hud-status-row" key={seat.seatId}>
              <div>
                <div className="hud-status-row__top">
                  <span className="hud-status-row__name">{seat.label}</span>
                  <span className={`hud-status hud-status--${tone}`}>
                    {formatSeatStatusLabel(seat)}
                  </span>
                </div>
                <div className="hud-status-row__identity">
                  {agentIdentity(seat) || seat.roleTitle || "Roster-defined agent"}
                </div>
                <div className="hud-status-row__detail">
                  {seat.taskSnippet ??
                    seat.roleTitle ??
                    "Waiting for the next Telegram-triggered update"}
                </div>
              </div>
              <div className="hud-status-row__identity">
                {seat.agentConfig?.sourceKind ?? "manual"}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
