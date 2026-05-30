import { describe, expect, it } from "vitest";
import {
  OfficeEventValidationError,
  normalizeOfficeEvent,
  officeEventActorLabel,
  officeEventDetail,
  officeEventHeadline,
  officeEventKindLabel,
  officeEventMeta,
  officeEventSourceLabel,
  officeEventToBubble,
  officeEventToEmote,
  officeEventToSeatPatch,
  parseOfficeEventInput,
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

  it("validates and sanitizes manual office event payloads", () => {
    expect(
      parseOfficeEventInput({
        kind: "telegram_message",
        status: "active",
        actorLabel: "Backup",
        message: "Hello",
        metadata: { transport: "manual" },
      }),
    ).toEqual({
      kind: "telegram_message",
      status: "active",
      id: undefined,
      ts: undefined,
      source: undefined,
      seatId: undefined,
      rosterKey: undefined,
      actorLabel: "Backup",
      telegramBot: undefined,
      profile: undefined,
      lane: undefined,
      chatLabel: undefined,
      message: "Hello",
      metadata: { transport: "manual" },
    });
  });

  it("rejects invalid manual office event payloads", () => {
    expect(() => parseOfficeEventInput({ kind: "totally_fake" })).toThrow(
      OfficeEventValidationError,
    );
    expect(() => parseOfficeEventInput({ kind: "agent_status", status: "broken" })).toThrow(
      OfficeEventValidationError,
    );
    expect(() => parseOfficeEventInput(["agent_status"])).toThrow(OfficeEventValidationError);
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

  it("formats shared activity timeline labels with actor, source, and detail", () => {
    const gatewayEvent = normalizeOfficeEvent({
      kind: "telegram_message",
      source: "hermes-gateway:backup",
      actorLabel: "Backup",
      rosterKey: "backup",
      telegramBot: "@Backupmik3bot",
      profile: "default",
      chatLabel: "Mike",
      message: "Reply ready · 3.2s · 2 calls · 512 chars",
    });

    expect(officeEventActorLabel(gatewayEvent)).toBe("Backup");
    expect(officeEventKindLabel(gatewayEvent.kind)).toBe("Telegram message");
    expect(officeEventSourceLabel(gatewayEvent)).toBe("Telegram gateway");
    expect(officeEventHeadline(gatewayEvent)).toBe("Backup · Telegram message");
    expect(officeEventMeta(gatewayEvent)).toBe(
      "Telegram gateway · Mike · default · @Backupmik3bot · backup",
    );
    expect(officeEventDetail(gatewayEvent)).toBe("Reply ready · 3.2s · 2 calls · 512 chars");

    const contextEvent = normalizeOfficeEvent({
      kind: "agent_context",
      source: "hermes-context:backup",
      profile: "default",
    });
    expect(officeEventActorLabel(contextEvent)).toBe("default");
    expect(officeEventSourceLabel(contextEvent)).toBe("Hermes context");
    expect(officeEventDetail(contextEvent)).toContain("agent_context");
  });

  it("keeps context-only telemetry from clobbering seat runtime", () => {
    const context = normalizeOfficeEvent({
      kind: "agent_context",
      actorLabel: "Backup",
      metadata: { contextOnly: true, usedTokens: 140_000, maxContextTokens: 272_000 },
    });
    expect(officeEventToSeatPatch(context)).toEqual({
      status: undefined,
      taskSnippet: undefined,
      runId: undefined,
      startedAt: undefined,
    });
    expect(officeEventToBubble(context)).toContain("ctx");
  });
});
