"use client";

import { useEffect, useState } from "react";
import type { SeatState } from "@/types/game";
import { signalFlagLabel } from "@/lib/agentSignals";
import { loadAgentStatusBoardCollapsed, saveAgentStatusBoardCollapsed } from "@/lib/persistence";
import type { OfficeEvent } from "@/lib/officeEvents";
import { officeEventDetail, officeEventHeadline, officeEventMeta } from "@/lib/officeEvents";
import {
  agentIdentity,
  countSeatStatuses,
  deriveSeatStatusReferenceNowMs,
  formatActivityCounterLabel,
  formatContextSummary,
  formatLastActionSummary,
  formatSeatStatusLabel,
  getSeatStatusTone,
} from "@/lib/agentStatus";
import { withBasePath } from "@/lib/utils";

function formatEventTime(timestamp: string | undefined) {
  if (!timestamp) return "recent";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "recent";
  return new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Australia/Melbourne",
  }).format(date);
}

function SeatSignals({ seat }: { seat: SeatState }) {
  const flags = seat.signalFlags ?? [];
  if (!flags.length) return null;

  return (
    <div className="hud-signal-badges">
      {flags.map((flag) => (
        <span key={flag} className={`hud-signal-badge hud-signal-badge--${flag}`}>
          {signalFlagLabel(flag)}
        </span>
      ))}
    </div>
  );
}

function ActivityTimeline({ events }: { events: OfficeEvent[] }) {
  if (!events.length) return null;

  return (
    <section className="hud-activity-feed" aria-label="Recent activity">
      <div className="hud-activity-feed__title">Recent activity</div>
      <div className="hud-activity-feed__list">
        {events.map((event) => (
          <article className="hud-activity-feed__item" key={event.id}>
            <div className="hud-activity-feed__top">
              <div className={`hud-status hud-status--${event.status ?? "idle"}`}>
                {event.status ?? "idle"}
              </div>
              <div className="hud-activity-feed__time">{formatEventTime(event.ts)}</div>
            </div>
            <div className="hud-activity-feed__headline">{officeEventHeadline(event)}</div>
            <div className="hud-activity-feed__meta">
              {officeEventMeta(event) || "Office telemetry"}
            </div>
            <div className="hud-activity-feed__detail">{officeEventDetail(event)}</div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default function AgentStatusBoard({
  seats,
  hidden = false,
  isMobile = false,
}: {
  seats: SeatState[];
  hidden?: boolean;
  isMobile?: boolean;
}) {
  const visibleSeats = seats.filter((seat) => seat.assigned);
  const [collapsed, setCollapsed] = useState(false);
  const [nowMs, setNowMs] = useState(() => deriveSeatStatusReferenceNowMs(visibleSeats));
  const [events, setEvents] = useState<OfficeEvent[]>([]);
  const counts = countSeatStatuses(visibleSeats, nowMs);

  useEffect(() => {
    const savedCollapsed = loadAgentStatusBoardCollapsed();
    setCollapsed(isMobile ? true : savedCollapsed);
  }, [isMobile]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      try {
        const response = await fetch(withBasePath("/api/office-events?limit=12"), {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as { events?: OfficeEvent[] };
        if (!cancelled) {
          setEvents([...(data.events ?? [])].reverse());
        }
      } catch {
        // ignore transient fetch failures
      }
    }

    void loadEvents();
    const interval = window.setInterval(() => {
      void loadEvents();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      saveAgentStatusBoardCollapsed(next);
      return next;
    });
  };

  if (hidden) {
    return null;
  }

  return (
    <aside
      className={`hud-status-board ${collapsed ? "hud-status-board--collapsed" : ""} ${
        isMobile ? "hud-status-board--mobile" : ""
      }`}
      aria-label="Agent status board"
    >
      <div className="hud-status-board__header">
        <div>
          <div className="hud-status-board__title">Agent roster</div>
          <div className="hud-status-board__subtitle">
            {visibleSeats.length} visible agents · freshness-aware telemetry
          </div>
        </div>
        <div className="hud-status-board__header-actions">
          <div className="hud-status-board__chips">
            <span className="hud-status hud-status--active">active {counts.active}</span>
            <span className="hud-status hud-status--idle">idle {counts.idle}</span>
            <span className="hud-status hud-status--stale">stale {counts.stale}</span>
            <span className="hud-status hud-status--warning">warning {counts.warning}</span>
            <span className="hud-status hud-status--error">error {counts.error}</span>
          </div>
          <button
            type="button"
            className="hud-status-board__toggle"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-controls="agent-status-board-list"
            title={collapsed ? "Expand agent roster" : "Collapse agent roster"}
          >
            {collapsed ? "Expand" : "Collapse"}
          </button>
        </div>
      </div>

      {!collapsed ? (
        <div className="hud-status-board__content" id="agent-status-board-list">
          <div className="hud-status-board__list">
            {visibleSeats.map((seat) => {
              const tone = getSeatStatusTone(seat, nowMs);
              return (
                <div className="hud-status-row" key={seat.seatId}>
                  <div>
                    <div className="hud-status-row__top">
                      <span className="hud-status-row__name">{seat.label}</span>
                      <span className={`hud-status hud-status--${tone}`}>
                        {formatSeatStatusLabel(seat, nowMs)}
                      </span>
                    </div>
                    <div className="hud-status-row__identity">
                      {agentIdentity(seat) || seat.roleTitle || "Roster-defined agent"}
                    </div>
                    {formatContextSummary(seat) ? (
                      <div className="hud-status-row__identity">{formatContextSummary(seat)}</div>
                    ) : null}
                    {formatLastActionSummary(seat) ? (
                      <div className="hud-status-row__identity">
                        {formatLastActionSummary(seat)}
                      </div>
                    ) : null}
                    <SeatSignals seat={seat} />
                    <div className="hud-status-row__detail">
                      Working on:{" "}
                      {seat.taskSnippet ??
                        seat.roleTitle ??
                        "Waiting for the next Telegram-triggered update"}
                    </div>
                  </div>
                  <div className="hud-status-row__identity">
                    {formatActivityCounterLabel(seat, nowMs) ??
                      seat.agentConfig?.sourceKind ??
                      "manual"}
                  </div>
                </div>
              );
            })}
          </div>
          <ActivityTimeline events={events} />
        </div>
      ) : null}
    </aside>
  );
}
