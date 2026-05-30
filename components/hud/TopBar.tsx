"use client";

import { forwardRef, useEffect, useState } from "react";
import Image from "next/image";
import { Menu, X } from "lucide-react";
import type { SeatState } from "@/types/game";
import { deriveSeatStatusReferenceNowMs, getSeatStatusTone } from "@/lib/agentStatus";
import type { HudPanelId, HudDockItem } from "./HudDock";
import CharacterPortrait from "./CharacterPortrait";

interface TopBarProps {
  seats: SeatState[];
  toolItems: HudDockItem[];
  openPanel: HudPanelId | null;
  onToggle: (id: HudPanelId) => void;
  iconOverrides?: Partial<Record<HudPanelId, string>>;
  onSeatClick?: (seatId: string) => void;
  isCompact?: boolean;
}

function seatDotColor(seat: SeatState, now: number): string {
  const tone = getSeatStatusTone(seat, now);
  if (tone === "active") return "yellow";
  if (tone === "stale") return "gray";
  if (tone === "warning") return "orange";
  if (tone === "error") return "red";
  if (tone === "vacant") return "gray";
  return "green";
}

const TopBar = forwardRef<HTMLDivElement, TopBarProps>(function TopBar(
  {
    seats,
    toolItems,
    openPanel,
    onToggle,
    iconOverrides,
    onSeatClick,
    isCompact = false,
  }: TopBarProps,
  ref,
) {
  const assignedSeats = seats.filter((s) => s.assigned);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => deriveSeatStatusReferenceNowMs(seats));
  const hasMobileToolMenu = toolItems.length > 0;

  useEffect(() => {
    if (openPanel) {
      setMobileMenuOpen(false);
    }
  }, [openPanel]);

  useEffect(() => {
    setNowMs(deriveSeatStatusReferenceNowMs(seats));
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [seats]);

  return (
    <div ref={ref} className={`layout-top ${isCompact ? "layout-top--compact" : ""}`}>
      <div className="layout-topbar__header">
        <div className="layout-topbar__title">
          <span className="layout-topbar__logo">TELEGRAM AGENT OFFICE</span>
        </div>

        <div className="layout-topbar__tools layout-topbar__tools--desktop">
          {toolItems.map((item) => {
            const active = openPanel === item.id;
            const override = iconOverrides?.[item.id];
            const src = override ?? (active ? item.iconActive : item.icon);
            return (
              <button
                key={item.id}
                type="button"
                data-dock-id={item.id}
                onClick={() => onToggle(item.id)}
                title={item.label}
                className={`topbar-tool-btn ${active ? "topbar-tool-btn--active" : ""}`}
              >
                <Image
                  src={src}
                  alt={item.label}
                  width={24}
                  height={24}
                  style={{ imageRendering: "pixelated", display: "block" }}
                  unoptimized
                />
              </button>
            );
          })}
        </div>

        <div className="layout-topbar__mobile-actions">
          <button
            type="button"
            className={`topbar-mobile-menu-btn ${mobileMenuOpen ? "topbar-mobile-menu-btn--active" : ""}`}
            onClick={() => {
              if (hasMobileToolMenu) {
                setMobileMenuOpen((current) => !current);
                return;
              }
              window.dispatchEvent(new Event("telegram-office:toggle-sidebar"));
            }}
            aria-label={
              hasMobileToolMenu
                ? mobileMenuOpen
                  ? "Close menu"
                  : "Open menu"
                : "Toggle office sidebar"
            }
            aria-expanded={hasMobileToolMenu ? mobileMenuOpen : undefined}
            aria-controls={hasMobileToolMenu ? "mobile-hud-menu" : undefined}
          >
            {hasMobileToolMenu && mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {hasMobileToolMenu && mobileMenuOpen && (
        <div id="mobile-hud-menu" className="layout-topbar__mobile-menu" role="menu">
          {toolItems.map((item) => {
            const active = openPanel === item.id;
            const override = iconOverrides?.[item.id];
            const src = override ?? (active ? item.iconActive : item.icon);
            return (
              <button
                key={item.id}
                type="button"
                className={`topbar-mobile-menu__item ${active ? "topbar-mobile-menu__item--active" : ""}`}
                onClick={() => {
                  onToggle(item.id);
                  setMobileMenuOpen(false);
                }}
                role="menuitem"
              >
                <span className="topbar-mobile-menu__icon">
                  <Image
                    src={src}
                    alt=""
                    width={20}
                    height={20}
                    style={{ imageRendering: "pixelated", display: "block" }}
                    unoptimized
                  />
                </span>
                <span className="topbar-mobile-menu__label">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="layout-topbar__agents" aria-label="Assigned agents">
        {assignedSeats.map((seat) => (
          <button
            key={seat.seatId}
            type="button"
            className={`topbar-agent-pill ${
              seat.status === "running" || seat.status === "returning"
                ? "topbar-agent-pill--active"
                : ""
            }`}
            onClick={() => onSeatClick?.(seat.seatId)}
            title={`${seat.label} — ${seat.agentConfig?.telegramBot ?? seat.status}`}
          >
            <div className="topbar-agent-pill__avatar">
              <CharacterPortrait
                spritePath={seat.spritePath}
                avatarPath={seat.avatarPath}
                name={seat.label}
              />
            </div>
            <span className="topbar-agent-pill__name">{seat.label}</span>
            <span className={`pixel-dot pixel-dot--${seatDotColor(seat, nowMs)}`} />
          </button>
        ))}
        {assignedSeats.length === 0 && (
          <span className="topbar-agent-pill__empty">No agents assigned</span>
        )}
      </div>
    </div>
  );
});

export default TopBar;
