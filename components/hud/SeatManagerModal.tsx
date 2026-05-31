"use client";

import "./seat-manager.css";

import { useEffect, useMemo, useState, useCallback } from "react";
import { X } from "lucide-react";
import { useStudio } from "@/lib/store";
import { createLogger } from "@/lib/logger";

const log = createLogger("SeatManager");
import { WORKER_SPRITES } from "@/components/game/config/animations";
import type { SeatState, SeatType, AgentConfig } from "@/types/game";
import { getAgentProvider, withBasePath } from "@/lib/utils";

const IS_AUGGIE = getAgentProvider() === "auggie";
import SeatList from "./seat-manager/SeatList";
import SeatDetailPanel from "./seat-manager/SeatDetailPanel";

function cleanValue(value: string) {
  return value.trim();
}

export default function SeatManagerModal({
  open,
  onClose,
  seats,
}: {
  open: boolean;
  onClose: () => void;
  seats: SeatState[];
}) {
  const { updateSeatConfig } = useStudio();
  const [selectedSeatId, setSelectedSeatId] = useState<string>("");
  const [draftSeatId, setDraftSeatId] = useState<string>("");
  const [name, setName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [officeName, setOfficeName] = useState("");
  const [officeRoom, setOfficeRoom] = useState("");
  const [spriteKey, setSpriteKey] = useState("");
  const [spritePath, setSpritePath] = useState("");
  const [avatarKey, setAvatarKey] = useState("");
  const [avatarPath, setAvatarPath] = useState("");
  const [draftSeatType, setDraftSeatType] = useState<SeatType>("worker");
  const [draftAgentConfig, setDraftAgentConfig] = useState<AgentConfig | undefined>(undefined);

  const [discoveredAgents, setDiscoveredAgents] = useState<AgentConfig[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(false);

  const selectedSeat = useMemo(
    () => seats.find((seat) => seat.seatId === selectedSeatId) ?? seats[0],
    [seats, selectedSeatId],
  );

  const officeOptions = useMemo(
    () =>
      Array.from(
        new Set(seats.map((seat) => cleanValue(seat.officeName ?? "")).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b)),
    [seats],
  );

  const roomOptions = useMemo(() => {
    const currentOffice = cleanValue(
      draftSeatId === selectedSeat?.seatId ? officeName : (selectedSeat?.officeName ?? ""),
    );
    return Array.from(
      new Set(
        seats
          .filter((seat) => {
            if (!currentOffice) return true;
            return cleanValue(seat.officeName ?? "") === currentOffice;
          })
          .map((seat) => cleanValue(seat.officeRoom ?? ""))
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b));
  }, [draftSeatId, officeName, seats, selectedSeat]);

  const fetchAgents = useCallback(async () => {
    setAgentsLoading(true);
    try {
      const res = await fetch(withBasePath("/api/agents/discover"));
      if (res.ok) {
        const data = await res.json();
        setDiscoveredAgents(Array.isArray(data.agents) ? data.agents : []);
      }
    } catch (err) {
      log.error("failed to fetch agents:", err);
    } finally {
      setAgentsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) fetchAgents();
  }, [open, fetchAgents]);

  useEffect(() => {
    if (open && seats.length > 0 && !seats.find((s) => s.seatId === selectedSeatId)) {
      setSelectedSeatId(seats[0].seatId);
    }
  }, [open, seats, selectedSeatId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !selectedSeat) return null;

  const usingDraft = draftSeatId === selectedSeat.seatId;
  const effectiveName = usingDraft ? name : selectedSeat.assigned ? selectedSeat.label : "";
  const effectiveRoleTitle = usingDraft ? roleTitle : (selectedSeat.roleTitle ?? "");
  const effectiveOfficeName = usingDraft ? officeName : (selectedSeat.officeName ?? "");
  const effectiveOfficeRoom = usingDraft ? officeRoom : (selectedSeat.officeRoom ?? "");
  const effectiveSpriteKey = usingDraft
    ? spriteKey
    : (selectedSeat.spriteKey ?? WORKER_SPRITES[0]?.key ?? "");
  const effectiveSpritePath = usingDraft
    ? spritePath
    : (selectedSeat.spritePath ?? WORKER_SPRITES[0]?.path ?? "");
  const effectiveAvatarKey = usingDraft
    ? avatarKey
    : (selectedSeat.avatarKey ?? WORKER_SPRITES[0]?.avatarKey ?? "");
  const effectiveAvatarPath = usingDraft
    ? avatarPath
    : (selectedSeat.avatarPath ?? WORKER_SPRITES[0]?.avatarPath ?? "");
  const effectiveSeatType = usingDraft ? draftSeatType : (selectedSeat.seatType ?? "worker");
  const effectiveAgentConfig = usingDraft ? draftAgentConfig : selectedSeat.agentConfig;

  const assignedCount = seats.filter((seat) => seat.assigned).length;
  const busy = selectedSeat.status === "running" || selectedSeat.status === "returning";

  const canSaveBase = Boolean(
    cleanValue(effectiveName) &&
    cleanValue(effectiveRoleTitle) &&
    effectiveSpriteKey &&
    effectiveSpritePath &&
    !busy,
  );
  const canSave =
    effectiveSeatType === "agent"
      ? canSaveBase && Boolean(effectiveAgentConfig?.agentId)
      : canSaveBase;

  const beginDraftForSeat = (seat: SeatState) => {
    setDraftSeatId(seat.seatId);
    setName(seat.assigned ? seat.label : "");
    setRoleTitle(seat.roleTitle ?? "");
    setOfficeName(seat.officeName ?? "");
    setOfficeRoom(seat.officeRoom ?? "");
    const fallbackSprite =
      WORKER_SPRITES.find((sprite) => sprite.key === seat.spriteKey) ?? WORKER_SPRITES[0];
    setSpriteKey(seat.spriteKey ?? fallbackSprite?.key ?? "");
    setSpritePath(seat.spritePath ?? fallbackSprite?.path ?? "");
    setAvatarKey(seat.avatarKey ?? fallbackSprite?.avatarKey ?? "");
    setAvatarPath(seat.avatarPath ?? fallbackSprite?.avatarPath ?? "");
    setDraftSeatType(seat.seatType ?? "worker");
    setDraftAgentConfig(seat.agentConfig);
  };

  const handleSelectSeat = (seat: SeatState) => {
    setSelectedSeatId(seat.seatId);
    beginDraftForSeat(seat);
  };

  const handleSave = () => {
    if (!canSave) return;
    updateSeatConfig(selectedSeat.seatId, {
      assigned: true,
      seatType: effectiveSeatType,
      label: cleanValue(effectiveName),
      roleTitle: cleanValue(effectiveRoleTitle),
      officeName: cleanValue(effectiveOfficeName) || undefined,
      officeRoom: cleanValue(effectiveOfficeRoom) || undefined,
      spriteKey: effectiveSpriteKey,
      spritePath: effectiveSpritePath,
      avatarKey: effectiveAvatarKey || undefined,
      avatarPath: effectiveAvatarPath || undefined,
      agentConfig: effectiveSeatType === "agent" ? effectiveAgentConfig : undefined,
    });
  };

  const handleUnassign = () => {
    if (busy) return;
    updateSeatConfig(selectedSeat.seatId, {
      assigned: false,
      seatType: "worker",
      roleTitle: undefined,
      spriteKey: undefined,
      spritePath: undefined,
      avatarKey: undefined,
      avatarPath: undefined,
      agentConfig: undefined,
    });
  };

  const handleSelectAgent = (agent: AgentConfig) => {
    if (!usingDraft) beginDraftForSeat(selectedSeat);
    setDraftAgentConfig(agent);
    setDraftSeatType("agent");
    const agentName = agent.identity?.name ?? agent.agentId;
    setName(agentName);
    setRoleTitle("Independent Agent");
  };

  const handleSwitchType = (type: SeatType) => {
    if (!usingDraft) beginDraftForSeat(selectedSeat);
    setDraftSeatType(type);
    if (type === "worker") {
      setDraftAgentConfig(undefined);
    }
  };

  const ensureDraft = () => {
    if (!usingDraft) beginDraftForSeat(selectedSeat);
  };

  const handleNameChange = (value: string) => {
    ensureDraft();
    setName(value);
  };

  const handleRoleTitleChange = (value: string) => {
    ensureDraft();
    setRoleTitle(value);
  };

  const handleOfficeNameChange = (value: string) => {
    ensureDraft();
    setOfficeName(value);
  };

  const handleOfficeRoomChange = (value: string) => {
    ensureDraft();
    setOfficeRoom(value);
  };

  const handleSpriteSelect = (
    nextSpriteKey: string,
    nextSpritePath: string,
    nextSpriteLabel: string,
    nextAvatarKey?: string,
    nextAvatarPath?: string,
  ) => {
    ensureDraft();
    setSpriteKey(nextSpriteKey);
    setSpritePath(nextSpritePath);
    setAvatarKey(nextAvatarKey ?? "");
    setAvatarPath(nextAvatarPath ?? "");
    if (!cleanValue(effectiveName)) setName(nextSpriteLabel);
  };

  const usedAgentIds = new Set(
    seats
      .filter(
        (s) => s.seatId !== selectedSeat.seatId && s.seatType === "agent" && s.agentConfig?.agentId,
      )
      .map((s) => s.agentConfig!.agentId),
  );

  return (
    <div
      className="seat-manager-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Seat Manager"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="seat-manager pixel-panel">
        <div className="seat-manager__header">
          <div className="seat-manager__header-main">
            <div>
              <div className="seat-manager__header-title">Team Management</div>
              <div className="seat-manager__header-subtitle">
                {seats.length} seats · {assignedCount} assigned · {seats.length - assignedCount}{" "}
                empty
              </div>
            </div>
            <div className="seat-manager__type-switcher">
              <button
                type="button"
                className={`pixel-button ${effectiveSeatType === "worker" ? "pixel-button--primary" : ""}`}
                onClick={() => handleSwitchType("worker")}
                disabled={busy}
              >
                Worker
              </button>
              <button
                type="button"
                className={`pixel-button ${effectiveSeatType === "agent" ? "pixel-button--primary" : ""}`}
                onClick={() => handleSwitchType("agent")}
                disabled={busy}
              >
                Agent
              </button>
            </div>
          </div>
          <button
            type="button"
            className="pixel-icon-btn seat-manager__close-btn"
            onClick={onClose}
            title="Close"
            aria-label="Close seat manager"
          >
            <X size={16} />
          </button>
        </div>

        <SeatList
          seats={seats}
          selectedSeatId={selectedSeat.seatId}
          onSelectSeat={handleSelectSeat}
        />

        <SeatDetailPanel
          selectedSeat={selectedSeat}
          effectiveName={effectiveName}
          effectiveRoleTitle={effectiveRoleTitle}
          effectiveOfficeName={effectiveOfficeName}
          effectiveOfficeRoom={effectiveOfficeRoom}
          effectiveSpriteKey={effectiveSpriteKey}
          effectiveSpritePath={effectiveSpritePath}
          effectiveAvatarPath={effectiveAvatarPath}
          effectiveSeatType={effectiveSeatType}
          effectiveAgentConfig={effectiveAgentConfig}
          officeOptions={officeOptions}
          roomOptions={roomOptions}
          busy={busy}
          canSave={canSave}
          agentsLoading={agentsLoading}
          discoveredAgents={discoveredAgents}
          usedAgentIds={usedAgentIds}
          onNameChange={handleNameChange}
          onRoleTitleChange={handleRoleTitleChange}
          onOfficeNameChange={handleOfficeNameChange}
          onOfficeRoomChange={handleOfficeRoomChange}
          onSpriteSelect={handleSpriteSelect}
          onSelectAgent={handleSelectAgent}
          onSave={handleSave}
          onUnassign={handleUnassign}
          onClose={onClose}
          isAuggie={IS_AUGGIE}
        />
      </div>
    </div>
  );
}
