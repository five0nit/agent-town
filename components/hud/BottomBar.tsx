"use client";
import { useEffect, useState } from "react";
import { Sparkles, Users } from "lucide-react";
import { LS_CONFIG } from "@/lib/constants";
import { countSeatStatuses, deriveSeatStatusReferenceNowMs } from "@/lib/agentStatus";
import { getBottomBarModelLabel, getHudConnectionIndicator } from "@/lib/hudConnection";
import type { ConnectionStatus, SessionMetrics, SeatState } from "@/types/game";
import ContextMeter from "./ContextMeter";

interface BottomBarProps {
  connection: ConnectionStatus;
  sessionMetrics: SessionMetrics;
  seats: SeatState[];
}

function hasSavedGateway() {
  return typeof window !== "undefined" && Boolean(localStorage.getItem(LS_CONFIG));
}

export default function BottomBar({ connection, sessionMetrics, seats }: BottomBarProps) {
  const [hasManualGateway, setHasManualGateway] = useState(false);
  const [nowMs, setNowMs] = useState(() => deriveSeatStatusReferenceNowMs(seats));

  useEffect(() => {
    setHasManualGateway(hasSavedGateway());
    setNowMs(Date.now());
  }, []);

  const totalSeats = seats.length;
  const assignedSeats = seats.filter((s) => s.assigned).length;
  const counts = countSeatStatuses(seats, nowMs);
  const workingCount = counts.active + counts.warning;
  const connectionIndicator = getHudConnectionIndicator(connection, seats, hasManualGateway, nowMs);
  const modelLabel = getBottomBarModelLabel(sessionMetrics.model, seats, nowMs);

  return (
    <div className="layout-bottombar">
      <div className="hud-pill hud-pill--connection">
        <span className={`pixel-dot pixel-dot--${connectionIndicator.dot}`} />
        <span>{connectionIndicator.label}</span>
      </div>
      <div className="hud-pill hud-pill--model">
        <Sparkles size={10} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{modelLabel}</span>
      </div>
      <ContextMeter
        usedTokens={sessionMetrics.usedTokens}
        maxTokens={sessionMetrics.maxContextTokens}
        fresh={sessionMetrics.fresh}
        inline
      />
      <div className="hud-pill hud-pill--metric">
        <Users size={10} />
        <span>
          {assignedSeats}/{totalSeats} seat
        </span>
      </div>
      <div className="hud-pill hud-pill--metric">
        <Sparkles size={10} />
        <span>
          {workingCount}/{assignedSeats} busy
        </span>
      </div>
    </div>
  );
}
