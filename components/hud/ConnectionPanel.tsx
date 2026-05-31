"use client";

import { useEffect, useState } from "react";
import { useStudio } from "@/lib/store";
import { LS_CONFIG, STATUS_LABELS } from "@/lib/constants";
import { getConnectionPanelSubtitle } from "@/lib/hudConnection";
import { parseGatewayAddress, getAgentProvider } from "@/lib/utils";
import HudFlyout from "./HudFlyout";

const DEFAULT_GATEWAY = "ws://127.0.0.1:18789";
const DEFAULT_TOKEN = process.env.NEXT_PUBLIC_GATEWAY_TOKEN ?? "";
const IS_AUGGIE = getAgentProvider() === "auggie";

type OfficeTabId = "rooms" | "relay" | "status";

function loadSavedConfig(): { url: string; token: string } {
  try {
    const raw = typeof window !== "undefined" ? localStorage.getItem(LS_CONFIG) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as { url?: string; token?: string };
      return {
        url: parsed.url || DEFAULT_GATEWAY,
        token: parsed.token || DEFAULT_TOKEN,
      };
    }
  } catch {}
  return { url: DEFAULT_GATEWAY, token: DEFAULT_TOKEN };
}

export default function ConnectionPanel({
  onClose,
  onOpenManager,
}: {
  onClose?: () => void;
  onOpenManager?: () => void;
}) {
  const { state, connect, disconnect } = useStudio();
  const [url, setUrl] = useState(DEFAULT_GATEWAY);
  const [token, setToken] = useState(DEFAULT_TOKEN);
  const [hasManualGateway, setHasManualGateway] = useState(IS_AUGGIE);
  const [activeTab, setActiveTab] = useState<OfficeTabId>("rooms");
  const isConnected = state.connection === "connected";
  const isConnecting = state.connection === "connecting";
  const isAuthFailed = state.connection === "auth_failed";
  const isUnreachable = state.connection === "unreachable";
  const isRateLimited = state.connection === "rate_limited";
  const [error, setError] = useState("");

  useEffect(() => {
    const saved = loadSavedConfig();
    setUrl(saved.url);
    setToken(saved.token);
    setHasManualGateway(IS_AUGGIE || Boolean(localStorage.getItem(LS_CONFIG)));
  }, []);

  const handleConnect = () => {
    setError("");
    if (IS_AUGGIE) {
      connect({ url: parseGatewayAddress("") ?? "", token: "" });
      return;
    }
    const parsed = parseGatewayAddress(url);
    if (!parsed) {
      setError("Invalid URL. Use ws://host:port or host:port.");
      return;
    }
    connect({ url: parsed, token: token.trim() });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      handleConnect();
    }
  };

  const subtitle = IS_AUGGIE
    ? `${STATUS_LABELS[state.connection]} (Auggie)`
    : getConnectionPanelSubtitle(state.connection, state.seats, hasManualGateway);
  const officeSubtitle = isConnected
    ? `Connected office · ${subtitle}`
    : `Add or reconnect an office relay · ${subtitle}`;
  const visibleSeats = state.seats.filter((seat) => seat.assigned);
  const officeNames = Array.from(
    new Set(
      visibleSeats
        .map((seat) => seat.officeName?.trim())
        .filter((office): office is string => Boolean(office)),
    ),
  );
  const roomNames = Array.from(
    new Set(
      visibleSeats
        .map((seat) => seat.officeRoom?.trim())
        .filter((room): room is string => Boolean(room)),
    ),
  );

  return (
    <HudFlyout
      title="Offices"
      subtitle={officeSubtitle}
      onClose={onClose}
      bodyClass="hud-flyout__body--office-tabs"
    >
      <div className="hud-panel__stack">
        <div className="hud-panel-tabs" role="tablist" aria-label="Office controls">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "rooms"}
            className={`hud-panel-tab ${activeTab === "rooms" ? "hud-panel-tab--active" : ""}`}
            onClick={() => setActiveTab("rooms")}
          >
            Rooms
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "relay"}
            className={`hud-panel-tab ${activeTab === "relay" ? "hud-panel-tab--active" : ""}`}
            onClick={() => setActiveTab("relay")}
          >
            Relay
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "status"}
            className={`hud-panel-tab ${activeTab === "status" ? "hud-panel-tab--active" : ""}`}
            onClick={() => setActiveTab("status")}
          >
            Status
          </button>
        </div>

        {activeTab === "rooms" ? (
          <div className="hud-panel__stack">
            <div className="hud-panel-card">
              <div className="hud-panel-card__eyebrow">Office layout</div>
              <div className="hud-panel-card__title">Office zones and desk groups</div>
              <div className="hud-panel-card__detail">
                Create separate offices, nest rooms inside them, and move seats between both from
                Team Management.
              </div>
            </div>
            <div className="hud-panel-card hud-panel-card--soft">
              <div className="hud-panel-card__eyebrow">Current map</div>
              <div className="hud-panel-card__title">
                {officeNames.length
                  ? `${officeNames.length} offices · ${roomNames.length || 1} room${roomNames.length === 1 ? "" : "s"}`
                  : "No named offices yet"}
              </div>
              <div className="hud-panel-card__detail">
                {officeNames.length
                  ? `${officeNames.join(" · ")}${roomNames.length ? ` · Rooms: ${roomNames.join(" · ")}` : ""}`
                  : `${visibleSeats.length} active seats are still using the default office layout.`}
              </div>
            </div>
            <div className="hud-panel-card hud-panel-card--soft">
              <div className="hud-panel-card__eyebrow">Assigned seats</div>
              <div className="hud-panel-card__title">{visibleSeats.length} visible agents</div>
              <div className="hud-panel-card__detail">
                Open Team Management to rename agents, move them between offices and rooms, and
                adjust office presence.
              </div>
            </div>
            {onOpenManager ? (
              <button
                type="button"
                className="pixel-button pixel-button--primary"
                onClick={onOpenManager}
              >
                Set up rooms
              </button>
            ) : null}
          </div>
        ) : null}

        {activeTab === "relay" ? (
          <div className="hud-panel__stack">
            {!IS_AUGGIE && !hasManualGateway && (
              <p style={{ color: "var(--pixel-muted)", fontSize: "8px" }}>
                This office can run from local Telegram/team-sync telemetry without a live relay.
                Add an office connection only if you want in-app task dispatch.
              </p>
            )}
            {!IS_AUGGIE && (
              <>
                <label className="hud-panel__label">Office relay URL</label>
                <input
                  className="pixel-input hud-panel__input"
                  value={url}
                  onChange={(event) => {
                    setUrl(event.target.value);
                    setError("");
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="ws://127.0.0.1:18789"
                  disabled={isConnected || isConnecting}
                />
                <label className="hud-panel__label">Office token</label>
                <input
                  className="pixel-input hud-panel__input"
                  type="password"
                  value={token}
                  onChange={(event) => {
                    setToken(event.target.value);
                    setError("");
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="optional"
                  disabled={isConnected || isConnecting}
                />
              </>
            )}
            {IS_AUGGIE && !isConnected && !isConnecting && (
              <p style={{ color: "var(--pixel-muted)", fontSize: "8px" }}>
                Using Auggie CLI as agent provider. Make sure <code>auggie</code> is installed and
                authenticated before adding this office.
              </p>
            )}
            {isAuthFailed && !error && (
              <p style={{ color: "var(--pixel-red)", fontSize: "8px" }}>
                Authentication failed. Token may be invalid or expired — please re-enter.
              </p>
            )}
            {isUnreachable && !error && (
              <p style={{ color: "var(--pixel-red)", fontSize: "8px" }}>
                Gateway is unreachable. Please check if your gateway is running.
              </p>
            )}
            {isRateLimited && !error && (
              <p style={{ color: "var(--pixel-red)", fontSize: "8px" }}>
                Too many failed attempts. Please wait a moment before retrying.
              </p>
            )}
            {error && <p style={{ color: "var(--pixel-red)", fontSize: "8px" }}>{error}</p>}
            {!isConnected && !isConnecting ? (
              <button
                type="button"
                className="pixel-button pixel-button--primary"
                onClick={handleConnect}
                disabled={!IS_AUGGIE && !url.trim()}
              >
                Add office
              </button>
            ) : null}
            {isConnected ? (
              <button type="button" className="pixel-button" onClick={disconnect}>
                Disconnect office
              </button>
            ) : null}
            {isConnecting ? (
              <button type="button" className="pixel-button" onClick={disconnect}>
                Cancel
              </button>
            ) : null}
          </div>
        ) : null}

        {activeTab === "status" ? (
          <div className="hud-panel__stack">
            <div className="hud-panel-card">
              <div className="hud-panel-card__eyebrow">Office status</div>
              <div className="hud-panel-card__title">{subtitle}</div>
              <div className="hud-panel-card__detail">{officeSubtitle}</div>
            </div>
            <div className="hud-panel-card hud-panel-card--soft">
              <div className="hud-panel-card__eyebrow">Trigger model</div>
              <div className="hud-panel-card__title">Telegram-first office</div>
              <div className="hud-panel-card__detail">
                Office presence can remain live from Telegram and telemetry even if relay task
                dispatch is disconnected.
              </div>
            </div>
            <div className="hud-panel-card hud-panel-card--soft">
              <div className="hud-panel-card__eyebrow">Connection mode</div>
              <div className="hud-panel-card__title">
                {IS_AUGGIE ? "Auggie bridge" : "Gateway relay"}
              </div>
              <div className="hud-panel-card__detail">
                {IS_AUGGIE
                  ? "Local Auggie CLI handles execution; relay URL and token are not required."
                  : hasManualGateway
                    ? "A manual office relay is configured for direct task dispatch into the office."
                    : "No manual relay configured yet — the office is currently relying on passive/local telemetry."}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </HudFlyout>
  );
}
