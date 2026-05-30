import { describe, expect, it } from "vitest";
import {
  OFFICE_REACTION_STEP_PX,
  getOfficeHandoffWaypoint,
  getOfficeReactionWaypoint,
  resolveOfficeHandoffParticipants,
  shouldAnimateOfficeEventReaction,
} from "../officeEventReactions";
import type { OfficeEvent } from "../officeEvents";

function makeEvent(kind: OfficeEvent["kind"], metadata?: OfficeEvent["metadata"]): OfficeEvent {
  return {
    id: `evt-${kind}`,
    ts: "2026-05-30T05:30:00.000Z",
    kind,
    status: kind === "agent_waiting" ? "waiting" : "active",
    source: "test",
    message: kind,
    metadata,
  };
}

describe("office event reactions", () => {
  it("animates only Telegram-driven office events", () => {
    expect(shouldAnimateOfficeEventReaction(makeEvent("telegram_message"))).toBe(true);
    expect(shouldAnimateOfficeEventReaction(makeEvent("telegram_mention"))).toBe(true);
    expect(shouldAnimateOfficeEventReaction(makeEvent("telegram_handoff"))).toBe(true);
    expect(shouldAnimateOfficeEventReaction(makeEvent("agent_status"))).toBe(false);
    expect(shouldAnimateOfficeEventReaction(makeEvent("agent_waiting"))).toBe(false);
  });

  it("steps agents out into the aisle opposite their desk-facing direction", () => {
    expect(getOfficeReactionWaypoint(100, 200, "up")).toEqual({
      x: 100,
      y: 200 + OFFICE_REACTION_STEP_PX,
      faceTarget: { x: 100, y: 200 },
    });
    expect(getOfficeReactionWaypoint(100, 200, "down")).toEqual({
      x: 100,
      y: 200 - OFFICE_REACTION_STEP_PX,
      faceTarget: { x: 100, y: 200 },
    });
    expect(getOfficeReactionWaypoint(100, 200, "left")).toEqual({
      x: 100 + OFFICE_REACTION_STEP_PX,
      y: 200,
      faceTarget: { x: 100, y: 200 },
    });
    expect(getOfficeReactionWaypoint(100, 200, "right")).toEqual({
      x: 100 - OFFICE_REACTION_STEP_PX,
      y: 200,
      faceTarget: { x: 100, y: 200 },
    });
  });

  it("reuses the destination desk aisle waypoint for handoffs", () => {
    expect(getOfficeHandoffWaypoint(160, 240, "left")).toEqual({
      x: 160 + OFFICE_REACTION_STEP_PX,
      y: 240,
      faceTarget: { x: 160, y: 240 },
    });
  });

  it("resolves canonical handoff participants from metadata aliases", () => {
    const event = makeEvent("telegram_handoff", {
      from: "Tony",
      to: "Backup",
    });
    expect(resolveOfficeHandoffParticipants(event)).toEqual({
      fromRosterKey: "pb0-openclaw-local",
      toRosterKey: "pb1-hermes-local",
    });
  });
});
