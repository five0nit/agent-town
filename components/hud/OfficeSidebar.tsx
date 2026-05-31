"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BgmState } from "@/lib/useBgm";
import type { ReactNode } from "react";
import { formatCompact, formatRelativeTime, STATUS_LABELS } from "@/lib/constants";
import { extractContextMetrics } from "@/lib/agentSignals";
import { withBasePath } from "@/lib/utils";
import type { OfficeEvent } from "@/lib/officeEvents";
import { officeEventDetail, officeEventHeadline, officeEventMeta } from "@/lib/officeEvents";
import {
  agentIdentity,
  countSeatStatuses,
  deriveSeatStatusReferenceNowMs,
  formatActivityCounterLabel,
  formatLastActionSummary,
  formatSeatStatusLabel,
  getSeatStatusTone,
} from "@/lib/agentStatus";
import type { ConnectionStatus, SeatState, SessionMetrics, TaskItem } from "@/types/game";
import type { HudDockItem, HudPanelId } from "./HudDock";

type SidebarSectionId = "overview" | "rooms" | "tasks" | "activity" | "music";

const SIDEBAR_COLLAPSED_KEY = "telegram-agent-office:sidebar-collapsed";
const SIDEBAR_SECTIONS_KEY = "telegram-agent-office:sidebar-sections";
const MOBILE_SIDEBAR_BREAKPOINT = 720;
const DEFAULT_SECTIONS: Record<SidebarSectionId, boolean> = {
  overview: true,
  rooms: true,
  tasks: true,
  activity: true,
  music: false,
};

function loadBoolean(key: string, fallback: boolean) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveValue(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota / privacy mode failures
  }
}

function shouldCollapseSidebarByDefault() {
  if (typeof window === "undefined") return false;
  return window.innerWidth <= MOBILE_SIDEBAR_BREAKPOINT;
}

function formatPercent(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "--";
  return `${Math.round(value * 100)}%`;
}

function contextRatio(metrics?: SessionMetrics) {
  if (!metrics) return undefined;
  if (
    typeof metrics.usedTokens === "number" &&
    typeof metrics.maxContextTokens === "number" &&
    metrics.maxContextTokens > 0
  ) {
    return metrics.usedTokens / metrics.maxContextTokens;
  }
  return undefined;
}

function cacheRatio(metrics?: SessionMetrics) {
  if (!metrics) return undefined;
  if (typeof metrics.cacheHitRatio === "number" && Number.isFinite(metrics.cacheHitRatio)) {
    return metrics.cacheHitRatio <= 1 ? metrics.cacheHitRatio : metrics.cacheHitRatio / 100;
  }
  if (
    typeof metrics.cachedInputTokens === "number" &&
    typeof metrics.inputTokens === "number" &&
    metrics.inputTokens > 0
  ) {
    return metrics.cachedInputTokens / metrics.inputTokens;
  }
  return undefined;
}

function formatContextBadge(metrics?: SessionMetrics) {
  const ratio = contextRatio(metrics);
  if (typeof ratio === "number") return `CTX ${formatPercent(ratio)}`;
  if (typeof metrics?.usedTokens === "number") return `CTX ${formatCompact(metrics.usedTokens)}`;
  return "CTX --";
}

function formatCacheBadge(metrics?: SessionMetrics) {
  const ratio = cacheRatio(metrics);
  if (typeof ratio === "number") return `CACHE ${formatPercent(ratio)}`;
  if (typeof metrics?.cachedInputTokens === "number")
    return `CACHE ${formatCompact(metrics.cachedInputTokens)}`;
  return "CACHE --";
}

function formatContextDetail(metrics?: SessionMetrics) {
  if (!metrics) return "No context telemetry yet";
  const used = typeof metrics.usedTokens === "number" ? formatCompact(metrics.usedTokens) : "--";
  const max =
    typeof metrics.maxContextTokens === "number" ? formatCompact(metrics.maxContextTokens) : "--";
  const remaining =
    typeof metrics.usedTokens === "number" &&
    typeof metrics.maxContextTokens === "number" &&
    metrics.maxContextTokens > metrics.usedTokens
      ? formatCompact(metrics.maxContextTokens - metrics.usedTokens)
      : undefined;
  const parts = [`${used}/${max}`];
  if (remaining) parts.push(`${remaining} left`);
  return parts.join(" · ");
}

function formatCacheDetail(metrics?: SessionMetrics) {
  if (!metrics) return "No cache telemetry yet";
  const ratio = cacheRatio(metrics);
  const cached =
    typeof metrics.cachedInputTokens === "number"
      ? formatCompact(metrics.cachedInputTokens)
      : undefined;
  const written =
    typeof metrics.cacheWriteTokens === "number"
      ? formatCompact(metrics.cacheWriteTokens)
      : undefined;
  const parts = [
    typeof ratio === "number" ? `${Math.round(ratio * 100)}% hit` : undefined,
    cached ? `${cached} reused` : undefined,
    written ? `${written} written` : undefined,
  ].filter(Boolean);
  return parts.join(" · ") || "No cache telemetry yet";
}

function machinePrefixFromSeat(seat: SeatState) {
  const candidates = [
    seat.agentConfig?.profile,
    seat.agentConfig?.lane,
    seat.agentConfig?.rosterKey,
    seat.label,
  ];
  for (const candidate of candidates) {
    const match = candidate?.match(/([a-z]+)\d+/i);
    if (match) return match[1].toLowerCase();
  }
  return undefined;
}

function seatMachineMeta(seat: SeatState) {
  const prefix = machinePrefixFromSeat(seat);
  if (prefix === "pb") {
    return {
      key: "local-wsl",
      tag: "Local / WSL",
      title: "Local machine office",
      subtitle: "pB lanes · Telegram-triggered workstation",
    };
  }
  if (prefix === "wb") {
    return {
      key: "work-mac",
      tag: "Work Mac",
      title: "Work machine office",
      subtitle: "wB lanes · Telegram-triggered workstation",
    };
  }

  const fallbackKey =
    seat.agentConfig?.rosterKey ??
    seat.agentConfig?.profile ??
    seat.agentConfig?.lane ??
    seat.seatId;
  return {
    key: fallbackKey,
    tag: fallbackKey,
    title: `${fallbackKey} machine office`,
    subtitle:
      [seat.agentConfig?.profile, seat.agentConfig?.lane, seat.agentConfig?.telegramBot]
        .filter(Boolean)
        .join(" · ") || "Telegram-triggered workstation",
  };
}

function seatOfficeMeta(seat: SeatState) {
  const machine = seatMachineMeta(seat);
  const officeName = seat.officeName?.trim();
  if (!officeName) return machine;
  return {
    key: `${machine.key}::office::${officeName.toLowerCase()}`,
    tag: machine.tag,
    title: officeName,
    subtitle: machine.title,
  };
}

function seatRoomMeta(seat: SeatState) {
  const office = seatOfficeMeta(seat);
  const roomName = seat.officeRoom?.trim();
  return {
    office,
    key: roomName
      ? `${office.key}::room::${roomName.toLowerCase()}`
      : `${office.key}::room::default`,
    title: roomName || "Open floor",
    subtitle: roomName ? `${office.title} · ${office.subtitle}` : `${office.title} · Shared floor`,
  };
}

function aggregateMetrics(metricsList: Array<SessionMetrics | undefined>) {
  const list = metricsList.filter(Boolean) as SessionMetrics[];
  if (!list.length) return undefined;

  const usedTokens = list.reduce((sum, metrics) => sum + (metrics.usedTokens ?? 0), 0);
  const maxContextTokens = list.reduce((sum, metrics) => sum + (metrics.maxContextTokens ?? 0), 0);
  const cachedInputTokens = list.reduce(
    (sum, metrics) => sum + (metrics.cachedInputTokens ?? 0),
    0,
  );
  const inputTokens = list.reduce((sum, metrics) => sum + (metrics.inputTokens ?? 0), 0);
  const cacheWriteTokens = list.reduce((sum, metrics) => sum + (metrics.cacheWriteTokens ?? 0), 0);

  return {
    fresh: list.every((metrics) => metrics.fresh !== false),
    usedTokens: usedTokens || undefined,
    maxContextTokens: maxContextTokens || undefined,
    cachedInputTokens: cachedInputTokens || undefined,
    inputTokens: inputTokens || undefined,
    cacheWriteTokens: cacheWriteTokens || undefined,
    cacheHitRatio:
      inputTokens > 0 && cachedInputTokens > 0 ? cachedInputTokens / inputTokens : undefined,
  } satisfies SessionMetrics;
}

function StatChip({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "good" | "warn";
}) {
  return (
    <div className={`office-sidebar__stat-chip office-sidebar__stat-chip--${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Section({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: SidebarSectionId;
  title: string;
  open: boolean;
  onToggle: (id: SidebarSectionId) => void;
  children: ReactNode;
}) {
  return (
    <section className="office-sidebar__section">
      <button
        type="button"
        className="office-sidebar__section-toggle"
        onClick={() => onToggle(id)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <span>{open ? "−" : "+"}</span>
      </button>
      {open ? <div className="office-sidebar__section-body">{children}</div> : null}
    </section>
  );
}

export default function OfficeSidebar({
  seats,
  tasks,
  connection,
  sessionMetrics,
  bgm,
  onOpenManager,
  toolItems,
  openPanel,
  onToggle,
  iconOverrides,
  panelContent,
}: {
  seats: SeatState[];
  tasks: TaskItem[];
  connection: ConnectionStatus;
  sessionMetrics: SessionMetrics;
  bgm: BgmState;
  onOpenManager: () => void;
  toolItems: HudDockItem[];
  openPanel: HudPanelId | null;
  onToggle: (id: HudPanelId) => void;
  iconOverrides?: Partial<Record<HudPanelId, string>>;
  panelContent?: ReactNode;
}) {
  const visibleSeats = useMemo(() => seats.filter((seat) => seat.assigned), [seats]);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [sections, setSections] = useState(DEFAULT_SECTIONS);
  const [expandedSeatId, setExpandedSeatId] = useState<string | null>(null);
  const [events, setEvents] = useState<OfficeEvent[]>([]);
  const [nowMs, setNowMs] = useState(() => deriveSeatStatusReferenceNowMs(visibleSeats));

  useEffect(() => {
    setCollapsed(loadBoolean(SIDEBAR_COLLAPSED_KEY, shouldCollapseSidebarByDefault()));
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(SIDEBAR_SECTIONS_KEY);
        if (raw) {
          setSections({
            ...DEFAULT_SECTIONS,
            ...(JSON.parse(raw) as Partial<typeof DEFAULT_SECTIONS>),
          });
        }
      } catch {
        setSections(DEFAULT_SECTIONS);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleSidebarToggle = () => {
      setCollapsed((current) => {
        const next = !current;
        saveValue(SIDEBAR_COLLAPSED_KEY, next);
        return next;
      });
    };

    const handleResize = () => {
      if (window.innerWidth <= MOBILE_SIDEBAR_BREAKPOINT) {
        setCollapsed((current) => {
          if (current) return current;
          saveValue(SIDEBAR_COLLAPSED_KEY, true);
          return true;
        });
      }
    };

    window.addEventListener("telegram-office:toggle-sidebar", handleSidebarToggle as EventListener);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener(
        "telegram-office:toggle-sidebar",
        handleSidebarToggle as EventListener,
      );
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const root = document.documentElement;
    const updateShift = () => {
      const width =
        !collapsed && window.innerWidth > 1100
          ? Math.ceil((sidebarRef.current?.getBoundingClientRect().width ?? 0) + 24)
          : 0;
      root.style.setProperty("--telegram-office-sidebar-shift", `${width}px`);
    };

    updateShift();
    const observer =
      typeof ResizeObserver !== "undefined" && sidebarRef.current
        ? new ResizeObserver(updateShift)
        : null;
    if (observer && sidebarRef.current) observer.observe(sidebarRef.current);
    window.requestAnimationFrame(updateShift);
    window.addEventListener("resize", updateShift);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateShift);
      root.style.removeProperty("--telegram-office-sidebar-shift");
    };
  }, [collapsed, toolItems.length, visibleSeats.length]);

  useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      try {
        const response = await fetch(withBasePath("/api/office-events?limit=18"), {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as { events?: OfficeEvent[] };
        if (!cancelled) {
          setEvents([...(data.events ?? [])].reverse());
        }
      } catch {
        // ignore polling blips
      }
    }

    void loadEvents();
    const interval = window.setInterval(() => void loadEvents(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  const counts = useMemo(() => countSeatStatuses(visibleSeats, nowMs), [nowMs, visibleSeats]);

  const fallbackMetricsBySeatId = useMemo(() => {
    const map = new Map<string, SessionMetrics>();
    for (const event of events) {
      const metrics = extractContextMetrics(event);
      if (!metrics) continue;
      const seat = visibleSeats.find(
        (candidate) =>
          event.rosterKey === candidate.agentConfig?.rosterKey ||
          event.profile === candidate.agentConfig?.profile ||
          event.actorLabel === candidate.label,
      );
      if (!seat) continue;
      map.set(seat.seatId, { ...(map.get(seat.seatId) ?? {}), ...metrics });
    }
    return map;
  }, [events, visibleSeats]);

  const officeGroups = useMemo(() => {
    const grouped = new Map<
      string,
      {
        key: string;
        title: string;
        subtitle: string;
        tag: string;
        seats: SeatState[];
        rooms: Map<string, { key: string; title: string; subtitle: string; seats: SeatState[] }>;
      }
    >();
    for (const seat of visibleSeats) {
      const office = seatOfficeMeta(seat);
      const room = seatRoomMeta(seat);
      const officeEntry =
        grouped.get(office.key) ??
        (() => {
          const created = {
            key: office.key,
            title: office.title,
            subtitle: office.subtitle,
            tag: office.tag,
            seats: [] as SeatState[],
            rooms: new Map<
              string,
              { key: string; title: string; subtitle: string; seats: SeatState[] }
            >(),
          };
          grouped.set(office.key, created);
          return created;
        })();

      officeEntry.seats.push(seat);
      const roomEntry = officeEntry.rooms.get(room.key);
      if (roomEntry) {
        roomEntry.seats.push(seat);
      } else {
        officeEntry.rooms.set(room.key, {
          key: room.key,
          title: room.title,
          subtitle: room.subtitle,
          seats: [seat],
        });
      }
    }

    return [...grouped.values()].map((office) => ({
      ...office,
      metrics: aggregateMetrics(
        office.seats.map((seat) => seat.contextMetrics ?? fallbackMetricsBySeatId.get(seat.seatId)),
      ),
      rooms: [...office.rooms.values()].map((room) => ({
        ...room,
        metrics: aggregateMetrics(
          room.seats.map((seat) => seat.contextMetrics ?? fallbackMetricsBySeatId.get(seat.seatId)),
        ),
      })),
    }));
  }, [fallbackMetricsBySeatId, visibleSeats]);

  const activeTasks = useMemo(
    () =>
      tasks
        .filter((task) => ["running", "submitted", "queued", "returning"].includes(task.status))
        .slice(0, 8),
    [tasks],
  );
  const showWorkspaceOnly = Boolean(panelContent);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      saveValue(SIDEBAR_COLLAPSED_KEY, next);
      return next;
    });
  };

  const toggleSection = (id: SidebarSectionId) => {
    setSections((current) => {
      const next = { ...current, [id]: !current[id] };
      saveValue(SIDEBAR_SECTIONS_KEY, next);
      return next;
    });
  };

  return (
    <aside
      ref={sidebarRef}
      className={`office-sidebar ${collapsed ? "office-sidebar--collapsed" : ""}`}
      aria-label="Pixel office sidebar"
    >
      {collapsed ? (
        <button
          type="button"
          className="office-sidebar__collapsed-tab"
          onClick={toggleCollapsed}
          aria-expanded={false}
          title="Open offices"
        >
          <span>Offices</span>
          <strong>{visibleSeats.length}</strong>
        </button>
      ) : (
        <div className="office-sidebar__content">
          <div className="office-sidebar__header">
            <div>
              <div className="office-sidebar__eyebrow">Telegram-triggered pixel office</div>
              <h2 className="office-sidebar__title">Offices</h2>
              <p className="office-sidebar__subtitle">
                Forked from agent-town and reshaped around Telegram events, context telemetry, and
                configurable office rooms.
              </p>
            </div>
            <div className="office-sidebar__header-actions">
              <button type="button" className="office-sidebar__manage" onClick={onOpenManager}>
                Manage seats
              </button>
              <button
                type="button"
                className="office-sidebar__collapse-inline"
                onClick={toggleCollapsed}
              >
                Hide
              </button>
            </div>
          </div>

          <div
            className="office-sidebar__tool-strip"
            role="tablist"
            aria-label="Sidebar office tools"
          >
            {toolItems.map((item) => {
              const active = openPanel === item.id;
              const src = iconOverrides?.[item.id] ?? (active ? item.iconActive : item.icon);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`office-sidebar__tool-item ${active ? "office-sidebar__tool-item--active" : ""}`}
                  onClick={() => onToggle(item.id)}
                  title={item.label}
                  aria-pressed={active}
                  role="button"
                >
                  <span className="office-sidebar__tool-icon">
                    <Image src={src} alt="" width={24} height={24} unoptimized />
                  </span>
                  <span className="office-sidebar__tool-label">{item.label}</span>
                </button>
              );
            })}
          </div>

          {panelContent ? (
            <div className="office-sidebar__workspace-shell">{panelContent}</div>
          ) : null}

          {!showWorkspaceOnly ? (
            <>
              <Section
                id="overview"
                title="Overview"
                open={sections.overview}
                onToggle={toggleSection}
              >
                <div className="office-sidebar__stats-grid">
                  <StatChip
                    label="Connection"
                    value={STATUS_LABELS[connection]}
                    tone={connection === "connected" ? "good" : "warn"}
                  />
                  <StatChip label="Agents" value={`${visibleSeats.length}`} />
                  <StatChip label="Offices" value={`${officeGroups.length}`} />
                  <StatChip
                    label="Active"
                    value={`${counts.active + counts.warning}`}
                    tone={counts.active + counts.warning > 0 ? "good" : "default"}
                  />
                  <StatChip label="Tasks" value={`${activeTasks.length}/${tasks.length}`} />
                </div>
                <div className="office-sidebar__session-card">
                  <div className="office-sidebar__session-top">
                    <div>
                      <div className="office-sidebar__session-label">Global context window</div>
                      <div className="office-sidebar__session-detail">
                        {formatContextDetail(sessionMetrics)}
                      </div>
                    </div>
                    <div className="office-sidebar__badge-row">
                      <span className="office-sidebar__metric-badge">
                        {formatContextBadge(sessionMetrics)}
                      </span>
                      <span className="office-sidebar__metric-badge office-sidebar__metric-badge--cache">
                        {formatCacheBadge(sessionMetrics)}
                      </span>
                    </div>
                  </div>
                  <div className="office-sidebar__session-subline">
                    {formatCacheDetail(sessionMetrics)}
                  </div>
                </div>
              </Section>

              <Section
                id="rooms"
                title="Office rooms"
                open={sections.rooms}
                onToggle={toggleSection}
              >
                <div className="office-sidebar__rooms">
                  {officeGroups.map((office) => (
                    <section
                      className="office-sidebar__room office-sidebar__room--office"
                      key={office.key}
                    >
                      <div className="office-sidebar__room-head">
                        <div>
                          <div className="office-sidebar__room-tag">{office.tag}</div>
                          <div className="office-sidebar__room-title">{office.title}</div>
                          <div className="office-sidebar__room-subtitle">{office.subtitle}</div>
                        </div>
                        <div className="office-sidebar__badge-stack">
                          <span className="office-sidebar__metric-badge">
                            {formatContextBadge(office.metrics)}
                          </span>
                          <span className="office-sidebar__metric-badge office-sidebar__metric-badge--cache">
                            {formatCacheBadge(office.metrics)}
                          </span>
                        </div>
                      </div>
                      <div className="office-sidebar__room-summary">
                        <span>{formatContextDetail(office.metrics)}</span>
                        <span>{formatCacheDetail(office.metrics)}</span>
                      </div>
                      <div className="office-sidebar__office-summary">
                        <span>
                          {office.rooms.length} room{office.rooms.length === 1 ? "" : "s"}
                        </span>
                        <span>
                          {office.seats.length} agent{office.seats.length === 1 ? "" : "s"}
                        </span>
                      </div>

                      {office.rooms.map((room) => (
                        <div className="office-sidebar__subroom" key={room.key}>
                          <div className="office-sidebar__subroom-head">
                            <div>
                              <div className="office-sidebar__subroom-title">{room.title}</div>
                              <div className="office-sidebar__subroom-subtitle">
                                {room.subtitle}
                              </div>
                            </div>
                            <div className="office-sidebar__badge-row office-sidebar__badge-row--seat">
                              <span className="office-sidebar__metric-badge">
                                {formatContextBadge(room.metrics)}
                              </span>
                              <span className="office-sidebar__metric-badge office-sidebar__metric-badge--cache">
                                {formatCacheBadge(room.metrics)}
                              </span>
                            </div>
                          </div>

                          <div className="office-sidebar__seat-list">
                            {room.seats.map((seat) => {
                              const tone = getSeatStatusTone(seat, nowMs);
                              const expanded = expandedSeatId === seat.seatId;
                              const seatMetrics =
                                seat.contextMetrics ?? fallbackMetricsBySeatId.get(seat.seatId);
                              const seatEvents = events.filter(
                                (event) =>
                                  event.rosterKey === seat.agentConfig?.rosterKey ||
                                  event.profile === seat.agentConfig?.profile ||
                                  event.actorLabel === seat.label,
                              );
                              return (
                                <article
                                  key={seat.seatId}
                                  className={`office-sidebar__seat-card office-sidebar__seat-card--${tone} ${expanded ? "office-sidebar__seat-card--expanded" : ""}`}
                                >
                                  <button
                                    type="button"
                                    className="office-sidebar__seat-toggle"
                                    onClick={() =>
                                      setExpandedSeatId((current) =>
                                        current === seat.seatId ? null : seat.seatId,
                                      )
                                    }
                                    aria-expanded={expanded}
                                  >
                                    <div className="office-sidebar__seat-topline">
                                      <div className="office-sidebar__seat-name-row">
                                        <span className="office-sidebar__seat-name">
                                          {seat.label}
                                        </span>
                                        <span className={`hud-status hud-status--${tone}`}>
                                          {formatSeatStatusLabel(seat, nowMs).toUpperCase()}
                                        </span>
                                      </div>
                                      <span className="office-sidebar__seat-counter">
                                        {formatActivityCounterLabel(seat, nowMs) ?? "Watching"}
                                      </span>
                                    </div>
                                    <div className="office-sidebar__badge-row office-sidebar__badge-row--seat">
                                      <span className="office-sidebar__metric-badge">
                                        {formatContextBadge(seatMetrics)}
                                      </span>
                                      <span className="office-sidebar__metric-badge office-sidebar__metric-badge--cache">
                                        {formatCacheBadge(seatMetrics)}
                                      </span>
                                    </div>
                                    <div className="office-sidebar__seat-identity">
                                      {agentIdentity(seat) ||
                                        seat.roleTitle ||
                                        "Telegram roster worker"}
                                    </div>
                                    <div className="office-sidebar__seat-task">
                                      {seat.taskSnippet ??
                                        seat.roleTitle ??
                                        "Waiting for the next Telegram-triggered event"}
                                    </div>
                                  </button>

                                  {expanded ? (
                                    <div className="office-sidebar__seat-expanded">
                                      <div className="office-sidebar__detail-grid">
                                        <div>
                                          <span className="office-sidebar__detail-label">
                                            Current context
                                          </span>
                                          <span className="office-sidebar__detail-value">
                                            {formatContextDetail(seatMetrics)}
                                          </span>
                                        </div>
                                        <div>
                                          <span className="office-sidebar__detail-label">
                                            Memory cache
                                          </span>
                                          <span className="office-sidebar__detail-value">
                                            {formatCacheDetail(seatMetrics)}
                                          </span>
                                        </div>
                                        <div>
                                          <span className="office-sidebar__detail-label">
                                            Last action
                                          </span>
                                          <span className="office-sidebar__detail-value">
                                            {formatLastActionSummary(seat) ?? "No recent event"}
                                          </span>
                                        </div>
                                        <div>
                                          <span className="office-sidebar__detail-label">
                                            Model lane
                                          </span>
                                          <span className="office-sidebar__detail-value">
                                            {[seatMetrics?.model, seatMetrics?.provider]
                                              .filter(Boolean)
                                              .join(" · ") || "Not reported yet"}
                                          </span>
                                        </div>
                                      </div>
                                      {seatEvents.length ? (
                                        <div className="office-sidebar__seat-feed">
                                          {seatEvents.slice(0, 3).map((event) => (
                                            <div
                                              className="office-sidebar__seat-feed-item"
                                              key={event.id}
                                            >
                                              <div className="office-sidebar__seat-feed-head">
                                                {officeEventHeadline(event)}
                                              </div>
                                              <div className="office-sidebar__seat-feed-meta">
                                                {officeEventMeta(event)}
                                              </div>
                                              <div className="office-sidebar__seat-feed-detail">
                                                {officeEventDetail(event)}
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      ) : null}
                                    </div>
                                  ) : null}
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </section>
                  ))}
                </div>
              </Section>

              <Section id="tasks" title="Live tasks" open={sections.tasks} onToggle={toggleSection}>
                <div className="office-sidebar__simple-list">
                  {activeTasks.length ? (
                    activeTasks.map((task) => (
                      <article className="office-sidebar__simple-item" key={task.taskId}>
                        <div className="office-sidebar__simple-top">
                          <span
                            className={`hud-status hud-status--${task.status === "failed" ? "error" : task.status === "completed" ? "idle" : "active"}`}
                          >
                            {task.status}
                          </span>
                          <span>{formatRelativeTime(task.completedAt ?? task.createdAt)}</span>
                        </div>
                        <div className="office-sidebar__simple-title">
                          {task.actorName ?? task.seatId ?? "Agent"}
                        </div>
                        <div className="office-sidebar__simple-detail">{task.message}</div>
                      </article>
                    ))
                  ) : (
                    <div className="office-sidebar__empty">No active tasks yet.</div>
                  )}
                </div>
              </Section>

              <Section
                id="activity"
                title="Recent activity"
                open={sections.activity}
                onToggle={toggleSection}
              >
                <div className="office-sidebar__simple-list">
                  {events.length ? (
                    events.slice(0, 10).map((event) => (
                      <article className="office-sidebar__simple-item" key={event.id}>
                        <div className="office-sidebar__simple-top">
                          <span
                            className={`hud-status hud-status--${event.status === "error" ? "error" : event.status === "warning" ? "warning" : event.status === "active" ? "active" : "idle"}`}
                          >
                            {event.status}
                          </span>
                          <span>{formatRelativeTime(event.ts)}</span>
                        </div>
                        <div className="office-sidebar__simple-title">
                          {officeEventHeadline(event)}
                        </div>
                        <div className="office-sidebar__simple-meta">{officeEventMeta(event)}</div>
                        <div className="office-sidebar__simple-detail">
                          {officeEventDetail(event)}
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="office-sidebar__empty">
                      Waiting for Telegram / Hermes telemetry.
                    </div>
                  )}
                </div>
              </Section>

              <Section id="music" title="Room audio" open={sections.music} onToggle={toggleSection}>
                <div className="office-sidebar__music">
                  <div className="office-sidebar__music-top">
                    <span>Ambient loop</span>
                    <strong>{Math.round(bgm.volume * 100)}%</strong>
                  </div>
                  <input
                    aria-label="Room loop volume"
                    className="office-sidebar__music-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(bgm.volume * 100)}
                    onChange={(event) => bgm.setVolume(Number(event.target.value))}
                  />
                </div>
              </Section>
            </>
          ) : null}
        </div>
      )}
    </aside>
  );
}
