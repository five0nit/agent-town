"use client";

import "./hud.css";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useStudio } from "@/lib/store";
import { isVisibleChatMessage } from "@/lib/constants";
import { MAIN_SESSION_KEY } from "@/lib/reducer";
import { useBgm } from "@/lib/useBgm";
import { loadOnboardingDone, loadGatewayConfig, saveOnboardingDone } from "@/lib/persistence";
import type { HudDockItem, HudPanelId } from "./HudDock";
import TopBar from "./TopBar";
import BottomBar from "./BottomBar";
import ConnectionPanel from "./ConnectionPanel";
import ChatPanel from "./ChatPanel";
import TaskPanel from "./TaskPanel";
import WorkerPanel from "./WorkerPanel";
import SeatManagerModal from "./SeatManagerModal";
import MusicControls from "./MusicControls";
import OnboardingOverlay from "./OnboardingOverlay";
import OfficeSidebar from "./OfficeSidebar";
import { withBasePath } from "@/lib/utils";

export default function GameHud() {
  const { state } = useStudio();
  const bgm = useBgm();
  const [openPanel, setOpenPanel] = useState<HudPanelId | null>(null);
  const [seatManagerOpen, setSeatManagerOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(
    () => !loadOnboardingDone() && !loadGatewayConfig(),
  );

  useEffect(() => {
    if (showOnboarding && openPanel === "connection") {
      setShowOnboarding(false);
      saveOnboardingDone();
    }
  }, [showOnboarding, openPanel]);

  useEffect(() => {
    if (
      state.connection === "auth_failed" ||
      state.connection === "unreachable" ||
      state.connection === "rate_limited"
    ) {
      setOpenPanel("connection");
    } else if (state.connection === "connected") {
      setOpenPanel((prev) => (prev === "connection" ? null : prev));
    }
  }, [state.connection]);

  const activeSessionKey = state.activeSessionKey ?? MAIN_SESSION_KEY;
  const visibleTasks = useMemo(
    () => state.tasks.filter((task) => task.sessionKey === activeSessionKey),
    [activeSessionKey, state.tasks],
  );
  const visibleMessages = useMemo(
    () =>
      state.chatMessages.filter(
        (message) => message.sessionKey === activeSessionKey && isVisibleChatMessage(message),
      ),
    [activeSessionKey, state.chatMessages],
  );
  const orderedTasks = useMemo(
    () => [...state.tasks].sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    [state.tasks],
  );

  const toolItems: HudDockItem[] = useMemo(
    () => [
      {
        id: "music",
        label: "Music",
        icon: withBasePath("/ui/icons/icon-music.png"),
        iconActive: withBasePath("/ui/icons/icon-music-active.png"),
      },
      {
        id: "connection",
        label: "Offices",
        icon: withBasePath("/ui/icons/icon-connection.png"),
        iconActive: withBasePath("/ui/icons/icon-connection-active.png"),
      },
      {
        id: "tasks",
        label: "Tasks",
        icon: withBasePath("/ui/icons/icon-tasks.png"),
        iconActive: withBasePath("/ui/icons/icon-tasks-active.png"),
      },
      {
        id: "workers",
        label: "Agents",
        icon: withBasePath("/ui/icons/icon-workers.png"),
        iconActive: withBasePath("/ui/icons/icon-workers-active.png"),
      },
    ],
    [],
  );

  const togglePanel = useCallback((id: HudPanelId) => {
    setOpenPanel((current) => (current === id ? null : id));
  }, []);

  const openSeatManager = useCallback(() => {
    setSeatManagerOpen(true);
  }, []);

  const closeSidebarPanel = useCallback(() => {
    setOpenPanel(null);
  }, []);

  const musicIconOverrides = useMemo(
    () =>
      bgm.volume <= 0
        ? { music: withBasePath("/ui/icons/icon-music-muted.png") as string }
        : undefined,
    [bgm.volume],
  );

  const sidebarPanelContent =
    openPanel === "music" ? (
      <MusicControls bgm={bgm} />
    ) : openPanel === "connection" ? (
      <ConnectionPanel onClose={closeSidebarPanel} onOpenManager={openSeatManager} />
    ) : openPanel === "tasks" ? (
      <TaskPanel tasks={visibleTasks} onClose={closeSidebarPanel} />
    ) : openPanel === "workers" ? (
      <WorkerPanel
        seats={state.seats}
        onOpenManager={openSeatManager}
        onClose={closeSidebarPanel}
      />
    ) : null;

  return (
    <div className="hud-overlay hud-overlay--telegram-office">
      <div className="hud-sidebar-shell">
        <OfficeSidebar
          seats={state.seats}
          tasks={orderedTasks}
          connection={state.connection}
          sessionMetrics={state.sessionMetrics}
          bgm={bgm}
          onOpenManager={openSeatManager}
          toolItems={toolItems}
          openPanel={openPanel}
          onToggle={togglePanel}
          iconOverrides={musicIconOverrides}
          panelContent={sidebarPanelContent}
        />
      </div>

      <TopBar
        seats={state.seats}
        toolItems={[]}
        openPanel={openPanel}
        onToggle={togglePanel}
        iconOverrides={musicIconOverrides}
      />

      <div className="layout-bottom">
        <div className="layout-bottom__left-cluster">
          <BottomBar
            connection={state.connection}
            sessionMetrics={state.sessionMetrics}
            seats={state.seats}
          />
        </div>

        <div style={{ flex: "1 1 auto" }} />

        <div className="hud-chat-dock">
          {openPanel === "chat" && (
            <div className="hud-chat-dock__panel">
              <ChatPanel
                messages={visibleMessages}
                tasks={visibleTasks}
                seats={state.seats}
                isConnected={state.connection === "connected"}
                sessions={state.sessions}
                activeSessionKey={state.activeSessionKey}
              />
            </div>
          )}
          <button
            type="button"
            className={`hud-chat-dock__btn ${openPanel === "chat" ? "hud-chat-dock__btn--active" : ""}`}
            onClick={() => togglePanel("chat")}
            title="Chat"
          >
            <img
              src={
                openPanel === "chat"
                  ? withBasePath("/ui/icons/icon-chat-active.png")
                  : withBasePath("/ui/icons/icon-chat.png")
              }
              alt="Chat"
              width={28}
              height={28}
              style={{ imageRendering: "pixelated" }}
            />
            <span className="hud-chat-dock__label">Chat</span>
          </button>
        </div>
      </div>

      <SeatManagerModal
        open={seatManagerOpen}
        onClose={() => setSeatManagerOpen(false)}
        seats={state.seats}
      />

      {showOnboarding && <OnboardingOverlay onDone={() => setShowOnboarding(false)} />}
    </div>
  );
}
