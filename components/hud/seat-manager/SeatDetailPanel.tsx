"use client";

import type { SeatState, SeatType, AgentConfig } from "@/types/game";
import CharacterPortrait from "../CharacterPortrait";
import SpritePreview from "./SpritePreview";

const ROLE_PRESETS = [
  "Frontend Engineer",
  "Backend Engineer",
  "AI Agent",
  "Product Manager",
  "Designer",
  "QA",
  "Researcher",
];

const OFFICE_PRESETS = ["Local Office", "Work Mac Office", "Mac Mini Office", "Client Demo Office"];
const ROOM_PRESETS = ["Launch Room", "Research Room", "Ops Room", "Client Room", "War Room"];

function seatStateLabel(seat: SeatState) {
  if (!seat.assigned) return "vacant";
  if (seat.status === "empty") return "idle";
  return seat.status;
}

function presetList(presets: string[], existing: string[], current?: string) {
  return Array.from(
    new Set([...presets, ...existing, current ?? ""].map((value) => value.trim()).filter(Boolean)),
  );
}

export interface SeatDetailPanelProps {
  selectedSeat: SeatState;
  effectiveName: string;
  effectiveRoleTitle: string;
  effectiveOfficeName: string;
  effectiveOfficeRoom: string;
  effectiveSpriteKey: string;
  effectiveSpritePath: string;
  effectiveAvatarPath?: string;
  effectiveSeatType: SeatType;
  effectiveAgentConfig: AgentConfig | undefined;
  officeOptions: string[];
  roomOptions: string[];
  busy: boolean;
  canSave: boolean;
  agentsLoading: boolean;
  discoveredAgents: AgentConfig[];
  usedAgentIds: Set<string>;
  onNameChange: (value: string) => void;
  onRoleTitleChange: (value: string) => void;
  onOfficeNameChange: (value: string) => void;
  onOfficeRoomChange: (value: string) => void;
  onSpriteSelect: (
    spriteKey: string,
    spritePath: string,
    spriteLabel: string,
    avatarKey?: string,
    avatarPath?: string,
  ) => void;
  onSelectAgent: (agent: AgentConfig) => void;
  onSave: () => void;
  onUnassign: () => void;
  onClose: () => void;
  isAuggie?: boolean;
}

export default function SeatDetailPanel({
  selectedSeat,
  effectiveName,
  effectiveRoleTitle,
  effectiveOfficeName,
  effectiveOfficeRoom,
  effectiveSpriteKey,
  effectiveSpritePath,
  effectiveAvatarPath,
  effectiveSeatType,
  effectiveAgentConfig,
  officeOptions,
  roomOptions,
  busy,
  canSave,
  agentsLoading,
  discoveredAgents,
  usedAgentIds,
  onNameChange,
  onRoleTitleChange,
  onOfficeNameChange,
  onOfficeRoomChange,
  onSpriteSelect,
  onSelectAgent,
  onSave,
  onUnassign,
  onClose,
  isAuggie,
}: SeatDetailPanelProps) {
  const officePresets = presetList(OFFICE_PRESETS, officeOptions, effectiveOfficeName);
  const roomPresets = presetList(ROOM_PRESETS, roomOptions, effectiveOfficeRoom);

  return (
    <div className="seat-manager__detail-panel">
      <div className="seat-manager__detail-hero">
        <div className="seat-manager__portrait-frame seat-manager__portrait-frame--large">
          {effectiveSpritePath ? (
            <CharacterPortrait
              spritePath={effectiveSpritePath}
              avatarPath={effectiveAvatarPath}
              name={effectiveName || "Crew preview"}
              large
            />
          ) : (
            <div style={{ fontSize: 8, color: "var(--pixel-muted)" }}>No character assigned</div>
          )}
        </div>

        <div className="seat-manager__hero-copy hud-panel__stack">
          <div className="seat-manager__hero-head">
            <div>
              <div className="seat-manager__hero-title">
                {selectedSeat.assigned ? effectiveName || selectedSeat.label : "Vacant Seat"}
              </div>
              <div className="seat-manager__hero-meta">
                {selectedSeat.seatId} · facing {selectedSeat.spawnFacing ?? "down"}
                {effectiveSeatType === "agent" && effectiveAgentConfig ? (
                  <span style={{ color: "var(--pixel-accent)", marginLeft: 6 }}>
                    agent:{effectiveAgentConfig.agentId}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="seat-manager__status-chip">{seatStateLabel(selectedSeat)}</div>
          </div>

          <div className="seat-manager__form-grid">
            <div>
              <label className="hud-panel__label">Name</label>
              <input
                className="pixel-input hud-panel__input"
                value={effectiveName}
                onChange={(event) => onNameChange(event.target.value)}
                disabled={busy}
                placeholder="Crew name"
              />
            </div>

            {effectiveSeatType === "agent" ? (
              <div>
                <label className="hud-panel__label">Agent</label>
                {agentsLoading ? (
                  <div className="pixel-input hud-panel__input seat-manager__muted-input">
                    Scanning...
                  </div>
                ) : discoveredAgents.length === 0 ? (
                  <div className="pixel-input hud-panel__input seat-manager__muted-input">
                    {isAuggie ? "Auggie" : "No agents found"}
                  </div>
                ) : (
                  <select
                    className="pixel-input hud-panel__input"
                    value={effectiveAgentConfig?.agentId ?? ""}
                    disabled={busy}
                    onChange={(e) => {
                      const agent = discoveredAgents.find((a) => a.agentId === e.target.value);
                      if (agent) onSelectAgent(agent);
                    }}
                  >
                    <option value="">-- select --</option>
                    {discoveredAgents.map((agent) => {
                      const isUsed = usedAgentIds.has(agent.agentId);
                      const label = `${agent.identity?.emoji ?? "◆"} ${agent.identity?.name ?? agent.agentId}`;
                      return (
                        <option key={agent.agentId} value={agent.agentId} disabled={isUsed}>
                          {isUsed ? `${label} (assigned)` : label}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            ) : null}
          </div>

          <div>
            <label className="hud-panel__label">Role / Title</label>
            <input
              className="pixel-input hud-panel__input"
              value={effectiveRoleTitle}
              onChange={(event) => onRoleTitleChange(event.target.value)}
              disabled={busy}
              placeholder="Role title"
            />
            <div className="seat-manager__preset-row">
              {ROLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="pixel-button seat-manager__preset-btn"
                  disabled={busy}
                  onClick={() => onRoleTitleChange(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="seat-manager__form-grid">
            <div>
              <label className="hud-panel__label">Office</label>
              <input
                className="pixel-input hud-panel__input"
                list="seat-manager-office-options"
                value={effectiveOfficeName}
                onChange={(event) => onOfficeNameChange(event.target.value)}
                disabled={busy}
                placeholder="e.g. Local Office"
              />
              <datalist id="seat-manager-office-options">
                {officePresets.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
              <div className="seat-manager__preset-row">
                {officePresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="pixel-button seat-manager__preset-btn"
                    disabled={busy}
                    onClick={() => onOfficeNameChange(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="hud-panel__label">Room</label>
              <input
                className="pixel-input hud-panel__input"
                list="seat-manager-room-options"
                value={effectiveOfficeRoom}
                onChange={(event) => onOfficeRoomChange(event.target.value)}
                disabled={busy}
                placeholder="e.g. Research Room"
              />
              <datalist id="seat-manager-room-options">
                {roomPresets.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
              <div className="seat-manager__preset-row">
                {roomPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="pixel-button seat-manager__preset-btn"
                    disabled={busy}
                    onClick={() => onOfficeRoomChange(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="seat-hint">
        {busy
          ? "This seat is currently active. Finish or stop the task before changing crew assignment."
          : effectiveSeatType === "agent"
            ? isAuggie
              ? "Agent seats are not supported with the Auggie provider. Switch to Worker mode to assign tasks."
              : "Pick an OpenClaw agent, set the office + room, then save. Offices are now separate from rooms so agents can move between offices cleanly."
            : "Set the seat name, role, office, and room, then save. Workers still execute tasks from the main agent."}
      </div>

      <SpritePreview
        selectedSpriteKey={effectiveSpriteKey}
        busy={busy}
        onSelectSprite={onSpriteSelect}
      />

      <div className="seat-manager__footer-actions">
        <button
          type="button"
          className="pixel-button"
          onClick={onUnassign}
          disabled={!selectedSeat.assigned || busy}
        >
          Unassign
        </button>
        <div className="seat-manager__footer-actions-right">
          <button type="button" className="pixel-button" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="pixel-button pixel-button--primary"
            onClick={onSave}
            disabled={!canSave}
          >
            {selectedSeat.assigned
              ? "Save Changes"
              : effectiveSeatType === "agent"
                ? "Assign Agent"
                : "Assign Character"}
          </button>
        </div>
      </div>
    </div>
  );
}
