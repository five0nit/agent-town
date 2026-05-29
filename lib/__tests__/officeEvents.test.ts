import { describe, expect, it } from "vitest";
import {
  normalizeOfficeEvent,
  officeEventToBubble,
  officeEventToEmote,
  officeEventToSeatPatch,
  resolveSeatForOfficeEvent,
} from "../officeEvents";
import type { SeatState } from "@/types/game";

function makeSeat(overrides: Partial<SeatState> = {}): SeatState {
  return {
    seatId: "seat-1",
    label: "Backup",
    seatType: "agent",
    assigned: true,
    status: "empty",
    agentConfig: {
      agentId: "pB1",
      rosterKey: "backup",
      telegramBot: "@Backupmik3bot",
      profile: "pB1",
      lane: "Hermes",
      sourceKind: "telegram-roster",
    },
    ...overrides,
  };
}

describe("office event mapping", () => {
  it("normalizes telegram mention events", () => {
    const event = normalizeOfficeEvent({ kind: "telegram_mention", actorLabel: "Backup" });
    expect(event.status).toBe("active");
    expect(event.message).toContain("telegram_mention");
  });

  it("resolves seats by roster identity", () => {
    const seat = makeSeat();
    const match = resolveSeatForOfficeEvent(
      [seat],
      normalizeOfficeEvent({ kind: "agent_waiting", rosterKey: "backup" }),
    );
    expect(match?.seatId).toBe("seat-1");
  });

  it("maps waiting and error states into seat runtime + reactions", () => {
    const waiting = normalizeOfficeEvent({
      kind: "agent_waiting",
      actorLabel: "Backup",
      message: "Awaiting Mike",
    });
    expect(officeEventToSeatPatch(waiting).status).toBe("returning");
    expect(officeEventToEmote(waiting)).toBe("emote:thinking");
    expect(officeEventToBubble(waiting)).toContain("Awaiting Mike");

    const failed = normalizeOfficeEvent({
      kind: "agent_error",
      actorLabel: "Backup",
      message: "Gateway failed",
    });
    expect(officeEventToSeatPatch(failed).status).toBe("failed");
    expect(officeEventToEmote(failed)).toBe("emote:fail");
  });
});
